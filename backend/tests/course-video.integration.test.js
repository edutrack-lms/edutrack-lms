// BE-VIDEO-02: real PostgreSQL + HTTP/JWT checks; draft for Tài's QA review.
// Use an explicit disposable test DB with migrations applied, never production.
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { createServer } = require('node:http');
const { Pool } = require('pg');
const { createApp } = require('../index');
const { createTokenService } = require('../services/token.service');
const { reviewVideoAsset } = require('../services/video-asset.service');

const connectionString = process.env.VIDEO_TEST_DATABASE_URL ||
  (process.env.CI === 'true' ? process.env.DATABASE_URL : undefined);

test('Course Detail video metadata on PostgreSQL', { skip: !connectionString }, async (t) => {
  const schema = `course_video_${randomUUID().replaceAll('-', '')}`;
  const control = new Pool({ connectionString, connectionTimeoutMillis: 5000 });
  const db = new Pool({ connectionString, options: `-c search_path=${schema},public`, connectionTimeoutMillis: 5000 });
  let createdSchema = false;
  let server;
  try {
    await control.query(`CREATE SCHEMA "${schema}"`);
    createdSchema = true;
    for (const name of ['001_init_schema.sql', '002_auth_hardening.sql', '003_course_content_fields.sql']) {
      await db.query(readFileSync(path.join(__dirname, '../../migrations', name), 'utf8'));
    }
    const tokenService = createTokenService({
      accessSecret: randomBytes(32).toString('hex'), refreshSecret: randomBytes(32).toString('hex')
    });
    const users = {};
    const tokens = {};
    for (const key of ['owner', 'other', 'admin', 'active', 'completed', 'dropped', 'unenrolled', 'suspended']) {
      const role = ['owner', 'other'].includes(key) ? 'instructor' : key === 'admin' ? 'admin' : 'student';
      users[key] = (await db.query(
        'INSERT INTO users (name,email,password_hash,role,status) VALUES ($1,$2,$3,$4,$5) RETURNING id,role',
        [key, `${key}@video91.test`, 'test-only-placeholder', role, key === 'suspended' ? 'suspended' : 'active']
      )).rows[0];
      tokens[key] = tokenService.issueTokenPair(users[key]).accessToken;
    }
    const course = (await db.query(
      "INSERT INTO courses (title,instructor_id,status) VALUES ('Video course',$1,'published') RETURNING id",
      [users.owner.id]
    )).rows[0];
    const modules = [];
    for (let index = 0; index < 3; index++) {
      modules.push((await db.query(
        'INSERT INTO modules (title,course_id,order_index) VALUES ($1,$2,$3) RETURNING id',
        [`Module ${index}`, course.id, index]
      )).rows[0]);
    }
    const fixtures = {};
    for (const [index, key] of ['ready', 'processing', 'failed', 'missing', 'quiz', 'second'].entries()) {
      const lesson = (await db.query(
        'INSERT INTO lessons (module_id,title,type,order_index,content,content_url) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
        [modules[key === 'second' ? 1 : 0].id, key, key === 'quiz' ? 'quiz' : 'video', index,
          'Private lesson text', `https://legacy.test/${key}`]
      )).rows[0];
      fixtures[key] = { lessonId: lesson.id };
      if (key !== 'missing') {
        const status = ['processing', 'failed'].includes(key) ? key : 'ready';
        fixtures[key].asset = (await db.query(
          'INSERT INTO video_assets (lesson_id,storage_url,duration,status) VALUES ($1,$2,600,$3) RETURNING *',
          [lesson.id, `https://media.test/${key}.mp4`, status]
        )).rows[0];
      }
    }
    for (const key of ['active', 'completed', 'dropped', 'suspended']) {
      await db.query('INSERT INTO enrollments (student_id,course_id,status) VALUES ($1,$2,$3)',
        [users[key].id, course.id, key === 'suspended' ? 'active' : key]);
    }
    // #93 now exposes this row only to the enrolled student who owns it.
    await db.query('INSERT INTO lesson_progress (student_id,lesson_id,percent,last_position) VALUES ($1,$2,50,300)',
      [users.active.id, fixtures.ready.lessonId]);
    const foreignCourse = (await db.query(
      "INSERT INTO courses (title,instructor_id,status) VALUES ('Other course',$1,'published') RETURNING id",
      [users.other.id]
    )).rows[0];
    const foreignModule = (await db.query(
      "INSERT INTO modules (title,course_id,order_index) VALUES ('Other module',$1,0) RETURNING id", [foreignCourse.id]
    )).rows[0];
    const foreignLesson = (await db.query(
      "INSERT INTO lessons (module_id,title,type,order_index) VALUES ($1,'Other video','video',0) RETURNING id", [foreignModule.id]
    )).rows[0];
    await db.query("INSERT INTO video_assets (lesson_id,storage_url,duration,status) VALUES ($1,$2,60,'ready')",
      [foreignLesson.id, 'https://private-other-course.test/video.mp4']);

    const queries = [];
    const observedDb = {
      query(sql, values) { queries.push({ sql, values }); return db.query(sql, values); },
      connect: () => db.connect()
    };
    server = createServer(createApp({ db: observedDb, tokenService }));
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const detailPath = `/api/v1/courses/${course.id}`;
    const request = async (role, url = detailPath, method = 'GET', body) => {
      queries.length = 0;
      const response = await fetch(`http://127.0.0.1:${server.address().port}${url}`, {
        method, headers: { ...(role ? { authorization: `Bearer ${tokens[role] || role}` } : {}),
          ...(body ? { 'content-type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      return { status: response.status, body: await response.json(), queries: [...queries] };
    };
    const allLessons = (result) => result.body.modules.flatMap((module) => module.lessons);
    const assertOutline = (result) => {
      assert.equal(result.status, 200);
      assert.equal(allLessons(result).length, 6);
      for (const lesson of allLessons(result)) {
        assert.equal(lesson.videoAsset, null);
        assert.equal(lesson.videoStatus, null);
        assert.equal(lesson.progress, null);
        assert.equal(lesson.content, undefined);
        assert.equal(lesson.contentUrl, undefined);
      }
      assert.equal(result.queries.some(({ sql }) => sql.includes('FROM video_assets')), false);
      assert.equal(JSON.stringify(result.body).includes('https://'), false);
    };
    for (const role of [null, 'unenrolled', 'dropped', 'other']) {
      await t.test(`${role || 'anonymous'} receives public outline with no video URLs`, async () => {
        assertOutline(await request(role));
      });
    }
    for (const role of ['active', 'completed', 'owner', 'admin']) {
      await t.test(`${role} sees only ready assets and explicit processing/failed states`, async () => {
        const result = await request(role);
        assert.equal(result.status, 200);
        const lessons = new Map(allLessons(result).map((lesson) => [lesson.id, lesson]));
        for (const key of ['ready', 'second']) {
          const lesson = lessons.get(fixtures[key].lessonId);
          assert.deepEqual(lesson.videoAsset, {
            id: fixtures[key].asset.id, lessonId: lesson.id,
            storageUrl: fixtures[key].asset.storage_url, duration: 600, status: 'ready'
          });
          assert.equal(lesson.videoStatus, 'ready');
        }
        for (const key of ['processing', 'failed', 'missing', 'quiz']) {
          const lesson = lessons.get(fixtures[key].lessonId);
          assert.equal(lesson.videoAsset, null);
          assert.equal(lesson.videoStatus, ['processing', 'failed'].includes(key) ? key : null);
        }
        for (const lesson of lessons.values()) {
          assert.deepEqual(lesson.progress, role === 'active' && lesson.id === fixtures.ready.lessonId
            ? { percent: 50, completed: false, lastPosition: 300 } : null);
          if (lesson.type === 'video') assert.equal(lesson.contentUrl, undefined);
        }
        assert.equal(JSON.stringify(result.body).includes('private-other-course.test'), false);
        assert.equal(JSON.stringify(result.body).includes(fixtures.processing.asset.storage_url), false);
        assert.equal(JSON.stringify(result.body).includes(fixtures.failed.asset.storage_url), false);
        const metadataQueries = result.queries.filter(({ sql }) => sql.includes('FROM video_assets'));
        assert.equal(metadataQueries.length, 1);
        assert.equal(metadataQueries[0].values[0].includes(foreignLesson.id), false);
        assert.equal(metadataQueries[0].values[0].includes(fixtures.quiz.lessonId), false);
        assert.deepEqual(result.body.modules.map((module) => module.id), modules.map((module) => module.id));
        assert.deepEqual(result.body.modules[0].lessons.map((lesson) => lesson.title), ['ready', 'processing', 'failed', 'missing', 'quiz']);
        assert.deepEqual(result.body.modules[2].lessons, []);
      });
    }
    await t.test('enrollment in a different course grants no video access', async () => {
      await db.query('INSERT INTO enrollments (student_id,course_id) VALUES ($1,$2)', [users.unenrolled.id, foreignCourse.id]);
      assertOutline(await request('unenrolled'));
    });
    await t.test('invalid token and suspended account return 401, not public fallback', async () => {
      for (const role of ['invalid-token', 'suspended']) {
        const result = await request(role);
        assert.equal(result.status, 401);
        assert.ok(result.body.requestId);
        assert.equal(result.body.modules, undefined);
        assert.equal(result.queries.some(({ sql }) => sql.includes('FROM video_assets')), false);
      }
    });
    await t.test('draft course remains hidden from students/non-owner; owner/admin can inspect', async () => {
      await db.query("UPDATE courses SET status='draft' WHERE id=$1", [course.id]);
      try {
        for (const role of [null, 'active', 'completed', 'other']) assert.equal((await request(role)).status, 404);
        for (const role of ['owner', 'admin']) {
          const result = await request(role);
          assert.equal(result.status, 200);
          assert.equal(allLessons(result)[0].videoStatus, 'ready');
        }
      } finally { await db.query("UPDATE courses SET status='published' WHERE id=$1", [course.id]); }
    });
    await t.test('invalid/missing course IDs return 400/404 without metadata', async () => {
      for (const [id, status] of [['invalid', 400], [randomUUID(), 404]]) {
        const result = await request('admin', `/api/v1/courses/${id}`);
        assert.equal(result.status, status);
        assert.ok(result.body.requestId);
        assert.equal(result.queries.some(({ sql }) => sql.includes('FROM video_assets')), false);
      }
    });
    await t.test('#90 write/review/update is reflected immediately in #91 reads', async () => {
      const storageUrl = 'https://media.test/new-video.mp4';
      const created = await request('owner', `/api/v1/courses/modules/${modules[0].id}/lessons`, 'POST',
        { title: 'New video', type: 'video', orderIndex: 6, videoAsset: { storageUrl, duration: 300 } });
      assert.equal(created.status, 201);
      const lessonId = created.body.id;
      const readLesson = async () => allLessons(await request('active')).find((lesson) => lesson.id === lessonId);
      assert.equal((await readLesson()).videoStatus, 'processing');
      const row = (await db.query('SELECT xmin::text AS version FROM video_assets WHERE lesson_id=$1', [lessonId])).rows[0];
      await reviewVideoAsset(db, lessonId, row.version, 'ready');
      assert.equal((await readLesson()).videoAsset.storageUrl, storageUrl);
      const updated = await request('owner', `/api/v1/courses/lessons/${lessonId}`, 'PATCH',
        { videoAsset: { storageUrl: 'https://media.test/replacement.mp4', duration: 400 } });
      assert.equal(updated.status, 200);
      const pending = await readLesson();
      assert.equal(pending.videoStatus, 'processing');
      assert.equal(pending.videoAsset, null);
      assert.equal(pending.contentUrl, undefined);
    });
  } finally {
    if (server?.listening) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
    await db.end();
    try {
      // Only the schema generated above is removed, never existing project data.
      if (createdSchema) await control.query(`DROP SCHEMA "${schema}" CASCADE`);
    } finally { await control.end(); }
  }
});
