// BE-PROGRESS-02: real PostgreSQL + HTTP/JWT; implementation draft for Tài.
// Explicit disposable test database only, never a production DATABASE_URL.
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { createServer } = require('node:http');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');
const { createApp } = require('../index');
const { createTokenService } = require('../services/token.service');

const connectionString = process.env.PROGRESS_TEST_DATABASE_URL ||
  (process.env.CI === 'true' ? process.env.DATABASE_URL : undefined);

test('Course Detail resume with PostgreSQL, JWT and Progress API', { skip: !connectionString }, async (t) => {
  const schema = `course_progress_${randomUUID().replaceAll('-', '')}`;
  const control = new Pool({ connectionString, connectionTimeoutMillis: 5000 });
  const db = new Pool({ connectionString, options: `-c search_path=${schema},public`, connectionTimeoutMillis: 5000 });
  let createdSchema = false;
  let server;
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
    const accessSecret = randomBytes(32).toString('hex');
    const tokenService = createTokenService({ accessSecret, refreshSecret: randomBytes(32).toString('hex') });
    const users = {};
    const tokens = {};
    for (const key of ['owner', 'other', 'admin', 'active', 'second', 'completed', 'dropped', 'unenrolled', 'suspended']) {
      const role = ['owner', 'other'].includes(key) ? 'instructor' : key === 'admin' ? 'admin' : 'student';
      users[key] = (await db.query(
        'INSERT INTO users (name,email,password_hash,role,status) VALUES ($1,$2,$3,$4,$5) RETURNING id,role',
        [key, `${key}@resume93.test`, 'test-only-placeholder', role, key === 'suspended' ? 'suspended' : 'active']
      )).rows[0];
      tokens[key] = tokenService.issueTokenPair(users[key]).accessToken;
    }
    const course = (await db.query(
      "INSERT INTO courses (title,instructor_id,status) VALUES ('Resume course',$1,'published') RETURNING id",
      [users.owner.id]
    )).rows[0];
    const modules = [];
    for (let i = 0; i < 3; i++) {
      modules.push((await db.query(
        'INSERT INTO modules (title,course_id,order_index) VALUES ($1,$2,$3) RETURNING id',
        [`Module ${i}`, course.id, i]
      )).rows[0]);
    }
    const lessons = {};
    for (const [i, key] of ['ready', 'processing', 'failed', 'missing', 'quiz', 'fresh', 'rounded'].entries()) {
      lessons[key] = (await db.query(
        'INSERT INTO lessons (module_id,title,type,order_index,content_url) VALUES ($1,$2,$3,$4,$5) RETURNING id',
        [modules[i > 4 ? 1 : 0].id, key, key === 'quiz' ? 'quiz' : 'video', i, 'https://legacy.test/hidden']
      )).rows[0].id;
      if (key !== 'missing') await db.query(
        'INSERT INTO video_assets (lesson_id,storage_url,duration,status) VALUES ($1,$2,$3,$4)',
        [lessons[key], `https://media.test/${key}.mp4`, key === 'rounded' ? 100000 : 600,
          ['processing', 'failed'].includes(key) ? key : 'ready']
      );
    }
    for (const key of ['active', 'second', 'completed', 'dropped', 'suspended', 'owner', 'admin', 'other']) {
      await db.query('INSERT INTO enrollments (student_id,course_id,status) VALUES ($1,$2,$3)',
        [users[key].id, course.id, ['completed', 'dropped'].includes(key) ? key : 'active']);
    }
    // Even stale rows or an enrollment for a non-student must never grant progress visibility.
    for (const key of Object.keys(users)) {
      await db.query(
        'INSERT INTO lesson_progress (student_id,lesson_id,percent,completed,last_position) VALUES ($1,$2,92,true,$3)',
        [users[key].id, lessons.ready, key === 'active' ? 60 : 30]
      );
    }
    for (const key of ['processing', 'failed', 'missing', 'quiz']) {
      await db.query('INSERT INTO lesson_progress (student_id,lesson_id,percent,last_position) VALUES ($1,$2,50,300)',
        [users.active.id, lessons[key]]);
    }
    const foreignCourse = (await db.query(
      "INSERT INTO courses (title,instructor_id,status) VALUES ('Other course',$1,'published') RETURNING id", [users.other.id]
    )).rows[0];
    const foreignModule = (await db.query(
      "INSERT INTO modules (title,course_id,order_index) VALUES ('Other module',$1,0) RETURNING id", [foreignCourse.id]
    )).rows[0];
    const foreignLesson = (await db.query(
      "INSERT INTO lessons (module_id,title,type,order_index) VALUES ($1,'Other lesson','video',0) RETURNING id", [foreignModule.id]
    )).rows[0];
    await db.query('INSERT INTO enrollments (student_id,course_id) VALUES ($1,$2)', [users.unenrolled.id, foreignCourse.id]);
    await db.query('INSERT INTO lesson_progress (student_id,lesson_id,percent,last_position) VALUES ($1,$2,10,6)',
      [users.active.id, foreignLesson.id]);

    const queries = [];
    const events = [];
    let failProgressRead = false;
    const observedDb = {
      query(sql, values) {
        queries.push({ sql, values });
        if (failProgressRead && sql.includes('FROM lesson_progress')) throw new Error('private-test-db-detail');
        return db.query(sql, values);
      },
      connect: () => db.connect()
    };
    server = createServer(createApp({ db: observedDb, tokenService,
      progressLogger: { info: (event) => events.push(event), warn: (event) => events.push(event) } }));
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const detailPath = `/api/v1/courses/${course.id}`;
    const request = async (role, url = detailPath, body) => {
      queries.length = 0;
      const response = await fetch(`http://127.0.0.1:${server.address().port}${url}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { ...(role ? { authorization: `Bearer ${tokens[role] || role}` } : {}),
          ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
      });
      return { status: response.status, body: await response.json(), queries: [...queries] };
    };
    const items = (result) => result.body.modules.flatMap((m) => m.lessons);
    const item = (result, key = 'ready') => items(result).find((l) => l.id === lessons[key]);
    const reads = (result) => result.queries.filter(({ sql }) => sql.includes('FROM lesson_progress'));

    await t.test('active/completed enrollments receive only their own saved progress in one batch', async () => {
      for (const role of ['active', 'second', 'completed']) {
        const result = await request(role);
        assert.equal(result.status, 200);
        assert.equal(result.body.isEnrolled, true, role);
        assert.deepEqual(item(result).progress, { percent: 92, completed: true, lastPosition: role === 'active' ? 60 : 30 });
        assert.equal(item(result, 'fresh').progress, null);
        assert.deepEqual(item(result, 'quiz').progress, role === 'active' ? {percent:50,completed:false,lastPosition:300} : null);
        assert.equal(reads(result).length, 1);
        assert.deepEqual(reads(result)[0].values, [users[role].id,
          Object.values(lessons)]);
        assert.equal(JSON.stringify(result.body).includes(foreignLesson.id), false);
        assert.deepEqual(result.body.modules.map((m) => m.id), modules.map((m) => m.id));
        assert.deepEqual(result.body.modules[2].lessons, []);
        assert.ok(result.body.courseProgress, 'Sprint 5 includes required lesson summary');
      }
    });
    await t.test('progress history remains readable without exposing unready/missing video URLs', async () => {
      const result = await request('active');
      for (const key of ['processing', 'failed', 'missing']) {
        assert.deepEqual(item(result, key).progress, { percent: 50, completed: false, lastPosition: 300 });
        assert.equal(item(result, key).videoAsset, null);
        assert.equal(item(result, key).contentUrl, undefined);
        assert.equal(item(result, key).videoStatus, key === 'missing' ? null : key);
      }
    });
    await t.test('public/non-student readers never query progress despite existing rows/enrollments', async () => {
      for (const role of [null, 'unenrolled', 'dropped', 'other', 'owner', 'admin']) {
        const result = await request(role);
        assert.equal(result.status, 200);
        assert.equal(result.body.isEnrolled, false, String(role));
        assert.ok(items(result).every((l) => l.progress === null));
        assert.equal(reads(result).length, 0);
      }
    });
    await t.test('query parameter identity spoofing cannot select another student or course', async () => {
      const result = await request('active', `${detailPath}?studentId=${users.second.id}&courseId=${foreignCourse.id}`);
      assert.equal(result.status, 200);
      assert.equal(item(result).progress.lastPosition, 60);
      assert.equal(reads(result)[0].values[0], users.active.id);
      assert.equal(reads(result)[0].values[1].includes(foreignLesson.id), false);
    });
    await t.test('fresh GET is read-only: no rows, timestamps or analytics events are changed', async () => {
      const before = (await db.query('SELECT * FROM lesson_progress ORDER BY id')).rows;
      const eventCount = events.length;
      const result = await request('active');
      assert.equal(result.status, 200);
      assert.equal(result.queries.some(({ sql }) => /\b(INSERT|UPDATE|DELETE)\b/.test(sql)), false);
      assert.deepEqual((await db.query('SELECT * FROM lesson_progress ORDER BY id')).rows, before);
      assert.equal(events.length, eventCount);
    });
    await t.test('#92 POST followed by a fresh GET resumes the latest position with sticky completion', async () => {
      for (const [watchedSeconds, percent, completed] of [[0, 0, false], [539, 89.83, false],
        [540, 90, true], [552, 92, true], [60, 92, true], [60, 92, true]]) {
        const written = await request('active', `/api/v1/lessons/${lessons.fresh}/progress`, { watchedSeconds });
        assert.equal(written.status, 200);
        const expected = { percent, completed, lastPosition: watchedSeconds };
        assert.deepEqual(written.body, expected);
        assert.deepEqual(item(await request('active'), 'fresh').progress, expected);
        assert.equal(item(await request('second'), 'fresh').progress, null);
      }
    });
    await t.test('GET does not infer completed=true from a rounded 90 percent', async () => {
      const written = await request('active', `/api/v1/lessons/${lessons.rounded}/progress`, { watchedSeconds: 89999 });
      assert.equal(written.status, 200);
      assert.deepEqual(item(await request('active'), 'rounded').progress,
        { percent: 90, completed: false, lastPosition: 89999 });
    });
    await t.test('enrollment revocation hides existing history on the next GET', async () => {
      await db.query("UPDATE enrollments SET status='dropped' WHERE student_id=$1 AND course_id=$2", [users.second.id, course.id]);
      const result = await request('second');
      assert.equal(result.status, 200);
      assert.equal(result.body.isEnrolled, false);
      assert.ok(items(result).every((l) => l.progress === null));
      assert.equal(reads(result).length, 0);
    });
    await t.test('invalid/expired token and suspended user get 401 without reading progress', async () => {
      const now = Math.floor(Date.now() / 1000);
      tokens.expired = jwt.sign({ tokenType: 'access', role: 'student', iat: now - 1000, exp: now - 100 },
        accessSecret, { algorithm: 'HS256', subject: users.active.id, jwtid: randomUUID(),
          issuer: 'edutrack-lms', audience: 'edutrack-lms-api' });
      for (const role of ['invalid-token', 'expired', 'suspended']) {
        const result = await request(role);
        assert.equal(result.status, 401);
        if (role === 'expired') assert.equal(result.body.code, 'TOKEN_EXPIRED');
        assert.ok(result.body.requestId);
        assert.equal(reads(result).length, 0);
      }
    });
    await t.test('draft and invalid/missing course IDs do not disclose progress', async () => {
      await db.query("UPDATE courses SET status='draft' WHERE id=$1", [course.id]);
      try {
        for (const role of [null, 'active', 'completed', 'other']) {
          const result = await request(role);
          assert.equal(result.status, 404);
          assert.equal(reads(result).length, 0);
        }
        for (const role of ['owner', 'admin']) {
          const result = await request(role);
          assert.equal(result.status, 200);
          assert.equal(result.body.isEnrolled, false, role);
          assert.ok(items(result).every((l) => l.progress === null));
          assert.equal(reads(result).length, 0);
        }
      } finally { await db.query("UPDATE courses SET status='published' WHERE id=$1", [course.id]); }
      for (const [id, status] of [['invalid', 400], [randomUUID(), 404]]) {
        const result = await request('active', `/api/v1/courses/${id}`);
        assert.equal(result.status, status);
        assert.equal(reads(result).length, 0);
      }
    });
    await t.test('read failures return a sanitized 500 instead of an empty successful progress response', async () => {
      failProgressRead = true;
      try {
        const result = await request('active');
        assert.equal(result.status, 500);
        assert.ok(result.body.requestId);
        assert.equal(result.body.modules, undefined);
        assert.equal(JSON.stringify(result.body).includes('private-test-db-detail'), false);
      } finally { failProgressRead = false; }
    });
    await t.test('no standalone GET progress endpoint was added', async () => {
      assert.equal((await request('active', `/api/v1/lessons/${lessons.ready}/progress`)).status, 404);
    });
  } finally {
    if (server?.listening) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
    await db.end();
    try {
      // Cleanup only this test's randomly generated schema, never existing data.
      if (createdSchema) await control.query(`DROP SCHEMA "${schema}" CASCADE`);
    } finally { await control.end(); }
  }
});
