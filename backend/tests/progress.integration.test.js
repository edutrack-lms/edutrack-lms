// BE-PROGRESS-01: implementation draft for Tài; explicit disposable test DB only.
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { createServer } = require('node:http');
const { Pool } = require('pg');
const { createApp } = require('../index');
const { createTokenService } = require('../services/token.service');

const connectionString = process.env.PROGRESS_TEST_DATABASE_URL ||
  (process.env.CI === 'true' ? process.env.DATABASE_URL : undefined);

test('Progress API with real PostgreSQL, JWT, concurrency and logs', { skip: !connectionString }, async (t) => {
  const schema = `progress_test_${randomUUID().replaceAll('-', '')}`;
  const control = new Pool({ connectionString, connectionTimeoutMillis: 5000 });
  const db = new Pool({ connectionString, options: `-c search_path=${schema},public`, connectionTimeoutMillis: 5000 });
  const servers = [];
  let createdSchema = false;
  try {
    await control.query(`CREATE SCHEMA "${schema}"`);
    createdSchema = true;
    for (const name of [
      '001_init_schema.sql',
      '002_auth_hardening.sql',
      '003_course_content_fields.sql',
      '004_video_progress_constraints.sql'
    ]) {
      await db.query(readFileSync(path.join(__dirname, '../../migrations', name), 'utf8'));
    }
    const tokenService = createTokenService({
      accessSecret: randomBytes(32).toString('hex'), refreshSecret: randomBytes(32).toString('hex')
    });
    const users = {};
    const tokens = {};
    for (const key of ['student', 'second', 'completed', 'dropped', 'unenrolled', 'suspended', 'instructor', 'admin']) {
      const role = ['instructor', 'admin'].includes(key) ? key : 'student';
      users[key] = (await db.query(
        'INSERT INTO users (name,email,password_hash,role,status) VALUES ($1,$2,$3,$4,$5) RETURNING id,role',
        [key, `${key}@progress92.test`, 'test-only-placeholder', role, key === 'suspended' ? 'suspended' : 'active']
      )).rows[0];
      tokens[key] = tokenService.issueTokenPair(users[key]).accessToken;
    }
    const course = (await db.query(
      "INSERT INTO courses (title,instructor_id,status) VALUES ('Progress course',$1,'published') RETURNING id",
      [users.instructor.id]
    )).rows[0];
    const module = (await db.query(
      "INSERT INTO modules (title,course_id,order_index) VALUES ('Module',$1,0) RETURNING id", [course.id]
    )).rows[0];
    for (const key of ['student', 'second', 'completed', 'dropped', 'suspended']) {
      await db.query('INSERT INTO enrollments (student_id,course_id,status) VALUES ($1,$2,$3)',
        [users[key].id, course.id, ['completed', 'dropped'].includes(key) ? key : 'active']);
    }
    const seedLesson = async ({ duration = 600, status = 'ready', type = 'video', withAsset = true,
      moduleId = module.id } = {}) => {
      const lesson = (await db.query(
        "INSERT INTO lessons (module_id,title,type,order_index) VALUES ($1,'Lesson',$2,0) RETURNING id",
        [moduleId, type]
      )).rows[0];
      if (withAsset) await db.query(
        'INSERT INTO video_assets (lesson_id,storage_url,duration,status) VALUES ($1,$2,$3,$4)',
        [lesson.id, 'https://media.test/private-source.mp4', duration, status]
      );
      return lesson.id;
    };
    const lessonId = await seedLesson();
    const logs = [];
    const logger = {
      info: (event) => logs.push({ level: 'info', ...JSON.parse(event) }),
      warn: (event) => logs.push({ level: 'warn', ...JSON.parse(event) })
    };
    const startServer = async (database = db, progressLogger = logger) => {
      const server = createServer(createApp({ db: database, tokenService, progressLogger }));
      servers.push(server);
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
      });
      return server;
    };
    const server = await startServer();
    const request = async (role, id, body, target = server) => {
      const response = await fetch(`http://127.0.0.1:${target.address().port}/api/v1/lessons/${id}/progress`, {
        method: 'POST', headers: { 'content-type': 'application/json',
          ...(role ? { authorization: `Bearer ${tokens[role] || role}` } : {}) }, body: JSON.stringify(body)
      });
      const result = { status: response.status, body: await response.json() };
      if (response.status >= 400) assert.ok(result.body.requestId);
      return result;
    };
    const readProgress = async (id, key = 'student') => (await db.query(
      'SELECT * FROM lesson_progress WHERE student_id=$1 AND lesson_id=$2', [users[key].id, id]
    )).rows[0];

    await t.test('authentication and student-only role checks run before any progress write', async () => {
      for (const [role, status] of [[null, 401], ['invalid-token', 401], ['suspended', 401], ['instructor', 403], ['admin', 403]]) {
        assert.equal((await request(role, lessonId, { watchedSeconds: 540 })).status, status);
      }
      assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM lesson_progress')).rows[0].n, 0);
      assert.equal(logs.length, 0);
    });
    await t.test('unenrolled/dropped student and enrollment in another course are forbidden', async () => {
      const foreignCourse = (await db.query(
        "INSERT INTO courses (title,instructor_id,status) VALUES ('Other course',$1,'published') RETURNING id", [users.instructor.id]
      )).rows[0];
      await db.query('INSERT INTO enrollments (student_id,course_id) VALUES ($1,$2)', [users.unenrolled.id, foreignCourse.id]);
      for (const role of ['unenrolled', 'dropped']) assert.equal((await request(role, lessonId, { watchedSeconds: 540 })).status, 403);
      assert.equal(await readProgress(lessonId), undefined);
      assert.equal(logs.length, 0);
    });
    await t.test('539/540/541 seconds, retry and seek-back preserve monotonic/sticky state', async () => {
      logs.length = 0;
      for (const [position, percent, completed] of [[0, 0, false], [539, 89.83, false], [540, 90, true],
        [541, 90.17, true], [552, 92, true], [60, 92, true], [60, 92, true]]) {
        const result = await request('student', lessonId, { watchedSeconds: position });
        assert.equal(result.status, 200);
        assert.deepEqual(result.body, { percent, completed, lastPosition: position });
      }
      const row = await readProgress(lessonId);
      assert.equal(Number(row.percent), 92);
      assert.equal(row.completed, true);
      assert.equal(row.last_position, 60);
      assert.equal(logs.filter((event) => event.eventName === 'video_progress_updated').length, 7);
      assert.equal(logs.filter((event) => event.eventName === 'video_completed').length, 1);
    });
    await t.test('rounded 90 percent does not complete before the raw 90 percent threshold', async () => {
      const id = await seedLesson({ duration: 100000 });
      logs.length = 0;
      let result = await request('student', id, { watchedSeconds: 89999 });
      assert.deepEqual(result.body, { percent: 90, completed: false, lastPosition: 89999 });
      assert.equal(logs.some((event) => event.eventName === 'video_completed'), false);
      result = await request('student', id, { watchedSeconds: 90000 });
      assert.deepEqual(result.body, { percent: 90, completed: true, lastPosition: 90000 });
      assert.equal(logs.filter((event) => event.eventName === 'video_completed').length, 1);
    });
    await t.test('invalid data/overflow return INVALID_PROGRESS without changing existing state', async () => {
      const before = await readProgress(lessonId);
      logs.length = 0;
      for (const body of [{}, [], { watchedSeconds: -1 }, { watchedSeconds: 1.5 }, { watchedSeconds: '540' },
        { watchedSeconds: null }, { watchedSeconds: 2147483648 }, { watchedSeconds: 601, totalSeconds: 999999 }]) {
        const result = await request('student', lessonId, body);
        assert.equal(result.status, 400);
        assert.equal(result.body.code, 'INVALID_PROGRESS');
      }
      assert.deepEqual(await readProgress(lessonId), before);
      assert.equal(logs.length, 8);
      assert.ok(logs.every((event) => event.level === 'warn' && event.eventName === 'video_progress_rejected'));
    });
    await t.test('forged identity/duration/completion fields cannot alter another student or logs', async () => {
      const id = await seedLesson();
      logs.length = 0;
      const result = await request('student', id, { watchedSeconds: 60,
        studentId: users.second.id, duration: 1, totalSeconds: 1, completed: true, percent: 100,
        courseId: randomUUID(), videoAssetId: randomUUID(), sessionId: 'not-a-session', timestamp: 'fake-time' });
      assert.deepEqual(result.body, { percent: 10, completed: false, lastPosition: 60 });
      assert.equal(await readProgress(id, 'second'), undefined);
      assert.equal(logs.length, 1);
      const event = logs[0];
      assert.equal(event.studentId, users.student.id);
      assert.equal(event.courseId, course.id);
      assert.equal(event.duration, 600);
      assert.equal(event.currentTime, 60);
      assert.equal(event.metadata.positionPercent, 10);
      assert.equal(event.sessionId, undefined);
      assert.equal(event.sessionWatchSeconds, undefined);
      assert.ok(Number.isFinite(Date.parse(event.timestamp)));
      assert.match(event.eventId, /^[0-9a-f-]{14}4[0-9a-f-]{21}$/);
      assert.equal(JSON.stringify(logs).includes(tokens.student), false);
      assert.equal(JSON.stringify(logs).includes('private-source.mp4'), false);
      assert.equal(JSON.stringify(logs).includes('fake-time'), false);
    });
    await t.test('completed enrollment can update, and two students have separate rows', async () => {
      for (const role of ['second', 'completed']) {
        assert.deepEqual((await request(role, lessonId, { watchedSeconds: 30 })).body,
          { percent: 5, completed: false, lastPosition: 30 });
        assert.equal((await readProgress(lessonId, role)).last_position, 30);
      }
      assert.equal((await readProgress(lessonId)).last_position, 60);
    });
    await t.test('missing/invalid IDs and draft course do not write or log success', async () => {
      logs.length = 0;
      assert.equal((await request('student', randomUUID(), { watchedSeconds: 1 })).status, 404);
      assert.equal((await request('student', 'invalid-id', { watchedSeconds: 1 })).status, 400);
      const before = await readProgress(lessonId);
      await db.query("UPDATE courses SET status='draft' WHERE id=$1", [course.id]);
      try { assert.equal((await request('student', lessonId, { watchedSeconds: 1 })).status, 404); }
      finally { await db.query("UPDATE courses SET status='published' WHERE id=$1", [course.id]); }
      assert.deepEqual(await readProgress(lessonId), before);
      assert.equal(logs.length, 0);
    });
    await t.test('quiz and absent/non-ready assets are rejected by the API', async () => {
      for (const options of [
        { type: 'quiz' },
        { withAsset: false },
        { status: 'processing' },
        { status: 'failed' }
      ]) {
        const id = await seedLesson(options);
        const result = await request('student', id, { watchedSeconds: 0 });

        assert.equal(result.status, 400);
        assert.equal(result.body.code, 'INVALID_PROGRESS');
        assert.equal(await readProgress(id), undefined);
      }
    });

    await t.test('database rejects non-positive video duration', async () => {
      for (const duration of [0, -1]) {
        const id = await seedLesson({ withAsset: false });

        await assert.rejects(
          db.query(
            `INSERT INTO video_assets
              (lesson_id, storage_url, duration, status)
            VALUES ($1, $2, $3, 'ready')`,
            [id, 'https://media.test/invalid-duration.mp4', duration]
          ),
          {
            code: '23514',
            constraint: 'chk_video_assets_duration_positive'
          }
        );

        const assets = await db.query(
          'SELECT id FROM video_assets WHERE lesson_id = $1',
          [id]
        );
        assert.equal(assets.rows.length, 0);
        assert.equal(await readProgress(id), undefined);
      }
    });
    await t.test('concurrent first writes/retries create one row and one completion transition', async () => {
      const id = await seedLesson();
      logs.length = 0;
      const positions = [540, 540, 600, 0, 300, 60, 599, 540];
      const results = await Promise.all(positions.map((watchedSeconds) => request('student', id, { watchedSeconds })));
      assert.ok(results.every((result) => result.status === 200));
      const rows = (await db.query('SELECT * FROM lesson_progress WHERE student_id=$1 AND lesson_id=$2', [users.student.id, id])).rows;
      assert.equal(rows.length, 1);
      assert.equal(Number(rows[0].percent), 100);
      assert.equal(rows[0].completed, true);
      assert.ok(positions.includes(rows[0].last_position));
      assert.equal(logs.filter((event) => event.eventName === 'video_completed').length, 1);
      assert.equal(logs.filter((event) => event.eventName === 'video_progress_updated').length, positions.length);
      assert.deepEqual((await request('student', id, { watchedSeconds: 10 })).body,
        { percent: 100, completed: true, lastPosition: 10 });
      assert.equal(logs.filter((event) => event.eventName === 'video_completed').length, 1);
    });
    await t.test('real transaction failures roll back new/existing progress without success logs', async () => {
      for (const failAt of ['INSERT INTO lesson_progress', 'COMMIT']) {
        const brokenDb = { query: (sql, values) => db.query(sql, values), async connect() {
          const client = await db.connect();
          return { release: (error) => client.release(error), query: (sql, values) =>
            sql.includes(failAt) ? client.query('SELECT 1/0') : client.query(sql, values) };
        } };
        const brokenServer = await startServer(brokenDb);
        const freshId = await seedLesson();
        const before = await readProgress(lessonId);
        logs.length = 0;
        for (const id of [freshId, lessonId]) assert.equal((await request('student', id, { watchedSeconds: 600 }, brokenServer)).status, 500);
        assert.equal(await readProgress(freshId), undefined);
        assert.deepEqual(await readProgress(lessonId), before);
        assert.equal(logs.length, 0);
      }
    });
    await t.test('events are emitted only after commit and logger failure never undoes success', async () => {
      let committed = false;
      const observingDb = { query: (sql, values) => db.query(sql, values), async connect() {
        const client = await db.connect();
        return { release: (error) => client.release(error), async query(sql, values) {
          const result = await client.query(sql, values);
          if (sql === 'COMMIT') committed = true;
          return result;
        } };
      } };
      const observed = [];
      const checkingServer = await startServer(observingDb, { info(event) { observed.push({ committed, event: JSON.parse(event) }); } });
      const id = await seedLesson();
      assert.equal((await request('student', id, { watchedSeconds: 540 }, checkingServer)).status, 200);
      assert.equal(observed.length, 2);
      assert.ok(observed.every((entry) => entry.committed));
      const failingLogger = { info() { throw new Error('log sink unavailable'); }, warn: () => Promise.reject(new Error('log sink unavailable')) };
      const failingServer = await startServer(db, failingLogger);
      const otherId = await seedLesson();
      assert.equal((await request('student', otherId, { watchedSeconds: 600 }, failingServer)).status, 200);
      assert.equal((await readProgress(otherId)).completed, true);
      assert.equal((await request('student', otherId, { watchedSeconds: 601 }, failingServer)).status, 400);
    });
    await t.test('course completion is updated while watch_sessions and GET-progress remain absent', async () => {
      assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM watch_sessions')).rows[0].n, 0);
      assert.equal((await db.query('SELECT status FROM enrollments WHERE student_id=$1 AND course_id=$2',
        [users.student.id, course.id])).rows[0].status, 'completed');
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/lessons/${lessonId}/progress`,
        { headers: { authorization: `Bearer ${tokens.student}` } });
      assert.equal(response.status, 404);
      const detail = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/courses/${course.id}`,
        { headers: { authorization: `Bearer ${tokens.student}` } });
      const lesson = (await detail.json()).modules.flatMap((item) => item.lessons).find((item) => item.id === lessonId);
      assert.deepEqual(lesson.progress, { percent: 92, completed: true, lastPosition: 60 },
        '#93 now returns the state written by #92 through Course Detail');
    });
  } finally {
    for (const server of servers) {
      if (server.listening) {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
      }
    }
    await db.end();
    try { if (createdSchema) await control.query(`DROP SCHEMA "${schema}" CASCADE`); }
    finally { await control.end(); }
  }
});
