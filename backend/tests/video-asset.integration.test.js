// Implementation draft for Tài: real PostgreSQL + HTTP + rollback verification.
// Only runs against an explicitly supplied test database, or CI's test DB.
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { createServer } = require('node:http');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { Pool } = require('pg');
const { createApp } = require('../index');
const { createLesson, updateLesson } = require('../services/lesson.service');
const { reviewVideoAsset } = require('../services/video-asset.service');
const runFile = promisify(execFile);

const connectionString = process.env.VIDEO_TEST_DATABASE_URL ||
  (process.env.CI === 'true' ? process.env.DATABASE_URL : undefined);

test('VideoAsset mutations on an isolated PostgreSQL schema', { skip: !connectionString }, async (t) => {
  const schema = `video_test_${randomUUID().replaceAll('-', '')}`;
  const control = new Pool({ connectionString, connectionTimeoutMillis: 5000 });
  const db = new Pool({ connectionString, options: `-c search_path=${schema},public`, connectionTimeoutMillis: 5000 });
  let server;
  try {
    await control.query(`CREATE SCHEMA "${schema}"`);
    for (const name of ['001_init_schema.sql', '002_auth_hardening.sql', '003_course_content_fields.sql']) {
      await db.query(readFileSync(path.join(__dirname, '../../migrations', name), 'utf8'));
    }
    const users = {};
    for (const [key, role] of [['owner', 'instructor'], ['other', 'instructor'], ['admin', 'admin'], ['student', 'student']]) {
      const result = await db.query(
        'INSERT INTO users (name,email,password_hash,role) VALUES ($1,$2,$3,$4) RETURNING id, role',
        [key, `${key}@test.example`, 'test-only-placeholder', role]
      );
      users[key] = result.rows[0];
    }
    const course = (await db.query('INSERT INTO courses (title,instructor_id) VALUES ($1,$2) RETURNING id', ['Course', users.owner.id])).rows[0];
    const module = (await db.query('INSERT INTO modules (title,course_id,order_index) VALUES ($1,$2,0) RETURNING id', ['Module', course.id])).rows[0];
    const tokenService = { verifyAccessToken(token) { return { sub: users[token].id }; } };
    server = createServer(createApp({ db, tokenService }));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const createPath = `/api/v1/courses/modules/${module.id}/lessons`;
    const asset = { storageUrl: 'https://media.example.test/demo.mp4', duration: 600 };
    const payload = { title: 'Video', type: 'video', orderIndex: 0, videoAsset: asset };
    const request = async (method, url, body, role = 'owner') => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}${url}`, {
        method, headers: { 'content-type': 'application/json', ...(role ? { authorization: `Bearer ${role}` } : {}) },
        body: JSON.stringify(body)
      });
      return { status: response.status, body: await response.json() };
    };
    const readAsset = async (lessonId) => (await db.query('SELECT *, xmin::text AS version FROM video_assets WHERE lesson_id=$1', [lessonId])).rows[0];
    let lessonId;
    let assetId;
    await t.test('owner creates lesson and processing asset; no legacy URL', async () => {
      const result = await request('POST', createPath, payload);
      assert.equal(result.status, 201);
      lessonId = result.body.id;
      assert.equal(result.body.videoAsset, null);
      assert.equal(result.body.videoStatus, 'processing');
      assert.equal(result.body.contentUrl, undefined);
      const row = await readAsset(lessonId);
      assetId = row.id;
      assert.equal(row.duration, 600);
      assert.equal(row.storage_url, asset.storageUrl);
      assert.equal(row.status, 'processing');
    });
    const patchPath = () => `/api/v1/courses/lessons/${lessonId}`;
    await t.test('non-owner/student/anonymous cannot create or patch', async () => {
      for (const role of ['other', 'student', null]) {
        for (const [method, url, body] of [['POST', createPath, payload], ['PATCH', patchPath(), { videoAsset: asset }]]) {
          const result = await request(method, url, body, role);
          assert.equal(result.status, role ? 403 : 401);
          assert.ok(result.body.requestId);
        }
      }
      assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM lessons')).rows[0].n, 1);
    });
    await t.test('invalid metadata, client status and quiz assets return 400', async () => {
      const bad = [null, {}, { ...asset, status: 'ready' }, { ...asset, duration: 0 },
        { ...asset, duration: 1.5 }, { ...asset, storageUrl: 'file:///tmp/a.mp4' }];
      for (const videoAsset of bad) {
        for (const [method, url, body] of [['POST', createPath, { ...payload, videoAsset }], ['PATCH', patchPath(), { videoAsset }]]) {
          const result = await request(method, url, body);
          assert.equal(result.status, 400);
          assert.equal(result.body.code, 'INVALID_REQUEST');
        }
      }
      assert.equal((await request('POST', createPath, { ...payload, type: 'quiz' })).status, 400);
      assert.equal((await request('PATCH', patchPath(), { videoStatus: 'ready' })).status, 400);
      assert.equal((await request('PATCH', patchPath(), { contentUrl: asset.storageUrl })).status, 400);
    });
    await t.test('asset-only PATCH succeeds without repeating lesson type; admin allowed', async () => {
      const result = await request('PATCH', patchPath(), { videoAsset: { ...asset, duration: 601 } }, 'admin');
      assert.equal(result.status, 200);
      assert.equal((await readAsset(lessonId)).id, assetId);
      assert.equal((await readAsset(lessonId)).duration, 601);
      assert.equal((await request('POST', createPath, { ...payload, title: 'Admin lesson' }, 'admin')).status, 201);
    });
    await t.test('internal review handles ready/failed and rejects stale token', async () => {
      const original = await readAsset(lessonId);
      await request('PATCH', patchPath(), { videoAsset: { ...asset, duration: 602 } });
      await assert.rejects(reviewVideoAsset(db, lessonId, original.version, 'ready'), { code: 'VIDEO_REVIEW_CONFLICT' });
      const pending = await readAsset(lessonId);
      assert.equal((await reviewVideoAsset(db, lessonId, pending.version, 'failed')).status, 'failed');
      assert.equal((await request('PATCH', patchPath(), { title: 'Failed asset' })).body.videoStatus, 'failed');
      await request('PATCH', patchPath(), { videoAsset: asset });
      const retried = await readAsset(lessonId);
      assert.equal(retried.status, 'processing');
      assert.equal((await reviewVideoAsset(db, lessonId, retried.version, 'ready')).status, 'ready');
      await assert.rejects(reviewVideoAsset(db, lessonId, retried.version, 'failed'), { code: 'VIDEO_REVIEW_CONFLICT' });
    });
    await t.test('omitted or identical asset preserves ready; changed source resets processing', async () => {
      const before = await readAsset(lessonId);
      let result = await request('PATCH', patchPath(), { title: 'Rename only' });
      assert.equal(result.body.videoAsset.storageUrl, asset.storageUrl);
      assert.equal((await readAsset(lessonId)).version, before.version);
      result = await request('PATCH', patchPath(), { videoAsset: asset });
      assert.equal(result.body.videoStatus, 'ready');
      result = await request('PATCH', patchPath(), { videoAsset: { ...asset, storageUrl: 'https://media.example.test/new.mp4' } });
      assert.equal(result.body.videoStatus, 'processing');
      assert.equal(result.body.videoAsset, null);
    });
    await t.test('video without asset and quiz mutations remain supported', async () => {
      const { videoAsset, ...withoutAsset } = payload;
      assert.equal((await request('POST', createPath, withoutAsset)).body.videoStatus, null);
      const quiz = await request('POST', createPath, { ...withoutAsset, type: 'quiz' });
      assert.equal(quiz.status, 201);
      assert.equal(quiz.body.videoAsset, null);
      const quizPath = `/api/v1/courses/lessons/${quiz.body.id}`;
      assert.equal((await request('PATCH', quizPath, { title: 'Rename quiz' })).status, 200);
      assert.equal((await request('PATCH', quizPath, { videoAsset: asset })).status, 400);
      assert.equal((await request('PATCH', quizPath, { type: 'video', videoAsset: asset })).body.videoStatus, 'processing');
      assert.equal((await request('PATCH', quizPath, { type: 'quiz' })).body.videoAsset, null);
      assert.ok(await readAsset(quiz.body.id), 'do not silently destroy existing asset/history');
    });
    await t.test('real transaction rolls back create/update when asset insert fails', async () => {
      const broken = { async connect() {
        const client = await db.connect();
        return { release: (error) => client.release(error), query: (sql, params) => {
          if (sql.includes('INSERT INTO video_assets')) return client.query('SELECT 1/0');
          return client.query(sql, params);
        } };
      } };
      const before = (await db.query('SELECT COUNT(*)::int AS n FROM lessons')).rows[0].n;
      await assert.rejects(createLesson(broken, module.id, payload, users.owner));
      assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM lessons')).rows[0].n, before);
      const title = (await db.query('SELECT title FROM lessons WHERE id=$1', [lessonId])).rows[0].title;
      const videoBefore = await readAsset(lessonId);
      await assert.rejects(updateLesson(broken, lessonId, { title: 'Must roll back', videoAsset: asset }, users.owner));
      assert.equal((await db.query('SELECT title FROM lessons WHERE id=$1', [lessonId])).rows[0].title, title);
      assert.equal((await readAsset(lessonId)).storage_url, videoBefore.storage_url);
    });
    await t.test('concurrent upserts retain a single asset', async () => {
      await Promise.all([603, 604, 605].map((duration) => updateLesson(db, lessonId, { videoAsset: { ...asset, duration } }, users.owner)));
      const result = await db.query('SELECT id FROM video_assets WHERE lesson_id=$1', [lessonId]);
      assert.equal(result.rows.length, 1);
      assert.equal(result.rows[0].id, assetId);
    });
    await t.test('operator CLI requires confirmation and refuses stale reviews', async () => {
      const runReview = (...args) => runFile(process.execPath,
        [path.join(__dirname, '../scripts/review-video-asset.js'), lessonId, ...args], {
          env: { ...process.env, DATABASE_URL: connectionString,
            PGOPTIONS: `-c search_path=${schema},public`, DOTENV_CONFIG_QUIET: 'true' },
          timeout: 10000
        });
      const inspection = await runReview();
      const token = JSON.parse(inspection.stdout).review_version;
      assert.ok(token);
      assert.equal(inspection.stdout.includes(asset.storageUrl), false);
      await assert.rejects(runReview(token, 'ready'), { code: 1 });
      assert.equal((await readAsset(lessonId)).status, 'processing');
      const approved = await runReview(token, 'ready', '--confirm-media-reviewed');
      assert.equal(JSON.parse(approved.stdout).status, 'ready');
      await assert.rejects(runReview(token, 'failed', '--confirm-media-reviewed'), { code: 1 });
      assert.equal((await readAsset(lessonId)).status, 'ready');
    });
    await t.test('invalid/missing resource IDs are 400/404', async () => {
      assert.equal((await request('PATCH', '/api/v1/courses/lessons/bad-id', { title: 'New' })).status, 400);
      assert.equal((await request('PATCH', `/api/v1/courses/lessons/${randomUUID()}`, { title: 'New' })).status, 404);
      assert.equal((await request('POST', `/api/v1/courses/modules/${randomUUID()}/lessons`, payload)).status, 404);
    });
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
    await db.end();
    // Only this test's freshly generated schema is removed; no existing tables.
    await control.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await control.end();
  }
});
