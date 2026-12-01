const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openEnvironment, testUrl } = require('./helpers/sprint7-environment');
const { readLesson } = require('../services/content-read.service');

test('Core lesson/progress GETs enforce identity and use SELECT-only PostgreSQL snapshots', { skip: !testUrl }, async t => {
  const e = await openEnvironment();
  try {
    const db = e.owner;
    const course = await e.addCourse(), module = await e.addModule(course);
    const lessons = {};
    for (const [index, name] of ['ready', 'quiz', 'processing', 'failed', 'missing', 'noquiz'].entries()) {
      lessons[name] = await e.addLesson(module, ['quiz', 'noquiz'].includes(name) ? 'quiz' : 'video', index, index < 2);
      await db.query('UPDATE lessons SET content=$2,content_url=$3 WHERE id=$1',
        [lessons[name], 'Approved lesson content', 'https://legacy.test/do-not-use.mp4']);
      if (['ready', 'processing', 'failed'].includes(name)) {
        await db.query('INSERT INTO video_assets(lesson_id,storage_url,duration,status) VALUES($1,$2,600,$3)',
          [lessons[name], `https://media.test/${name}.mp4`, name]);
      }
    }
    const quiz = await e.addQuiz(lessons.quiz);
    await db.query("UPDATE quizzes SET status='draft' WHERE id=$1", [quiz]);
    await db.query("INSERT INTO questions(quiz_id,text,points,order_index) VALUES($1,'hidden-question-answer',1,0)", [quiz]);
    const second = await e.addUser('read_second'), completed = await e.addUser('read_completed');
    const dropped = await e.addUser('read_dropped'), absent = await e.addUser('read_absent');
    const suspended = await e.addUser('read_suspended');
    for (const [user, status] of [[e.student, 'active'], [second, 'active'], [completed, 'completed'],
      [dropped, 'dropped'], [suspended, 'active'], [e.instructor, 'active'], [e.other, 'active'], [e.admin, 'active']]) {
      await e.enroll(course, user, status);
      await db.query('INSERT INTO lesson_progress(student_id,lesson_id,percent,completed,last_position) VALUES($1,$2,$3,$4,$5)',
        [user.id, lessons.ready, user.id === e.student.id ? 92 : 20, user.id === e.student.id, user.id === e.student.id ? 60 : 120]);
    }
    await db.query("UPDATE users SET status='suspended' WHERE id=$1", [suspended.id]);
    const foreign = await e.addCourse('Not enrolled here'), foreignModule = await e.addModule(foreign);
    const foreignLesson = await e.addLesson(foreignModule, 'video');
    await e.enroll(foreign, absent);
    const empty = await e.addCourse('No required lessons'), emptyModule = await e.addModule(empty);
    await e.addLesson(emptyModule, 'video', 0, false);
    await e.enroll(empty, e.student);
    const lessonPath = `/lessons/${lessons.ready}`, progressPath = `/courses/${course}/progress`;

    async function inventory() {
      const tables = (await db.query(`SELECT tablename FROM pg_tables WHERE schemaname=$1 ORDER BY tablename`, [e.schema])).rows;
      assert.equal(tables.length, 16);
      const result = {};
      for (const { tablename } of tables) {
        result[tablename] = (await db.query(`SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]') AS rows
          FROM "${e.schema}"."${tablename}" t`)).rows[0].rows;
      }
      return result;
    }
    const initial = await inventory();

    await t.test('authentication precedes path validation and failures cannot be cached', async () => {
      for (const route of ['/lessons/invalid', '/courses/invalid/progress']) {
        const guest = await e.request(route, null, 401);
        assert.equal(guest.body.code, 'AUTH_REQUIRED');
        assert.equal(guest.headers.get('cache-control'), 'no-store');
        assert.equal((await e.request(route, e.student, 400)).body.code, 'INVALID_UUID');
      }
      for (const route of [lessonPath, progressPath]) {
        assert.equal((await e.request(route, e.student, 401, { authorization: 'Bearer invalid-token' })).body.code, 'INVALID_TOKEN');
        assert.equal((await e.request(route, suspended, 401)).body.code, 'AUTH_ACCOUNT_INACTIVE');
      }
    });
    await t.test('student sees own stored progress; completion and latest position stay distinct', async () => {
      const response = await e.request(lessonPath, e.student);
      assert.equal(response.body.courseId, course);
      assert.deepEqual(response.body.lesson.progress, { percent: 92, completed: true, lastPosition: 60 });
      assert.equal(response.body.lesson.videoAsset.storageUrl, 'https://media.test/ready.mp4');
      assert.equal(response.body.lesson.contentUrl, undefined);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.deepEqual((await e.request(lessonPath, second)).body.lesson.progress, { percent: 20, completed: false, lastPosition: 120 });
      assert.equal((await e.request(`/lessons/${lessons.missing}`, e.student)).body.lesson.progress, null);
      await e.request(lessonPath, completed);
    });
    await t.test('owner/admin get content with null progress even when stale progress rows exist', async () => {
      for (const actor of [e.instructor, e.admin]) {
        assert.equal((await e.request(lessonPath, actor)).body.lesson.progress, null);
      }
      for (const actor of [e.other, dropped, absent]) await e.request(lessonPath, actor, 403);
      await e.request(`/lessons/${foreignLesson}`, e.student, 403);
      await e.request(`/lessons/${randomUUID()}`, e.student, 404);
    });
    await t.test('unready video never exposes current or legacy storage URLs', async () => {
      for (const name of ['processing', 'failed', 'missing']) {
        const lesson = (await e.request(`/lessons/${lessons[name]}`, e.student)).body.lesson;
        assert.equal(lesson.videoAsset, null);
        assert.equal(lesson.videoStatus, name === 'missing' ? null : name);
        assert.equal(lesson.contentUrl, undefined);
        assert.ok(!JSON.stringify(lesson).includes('https://'));
      }
    });
    await t.test('quiz metadata does not reveal questions/answers or change quiz publication policy', async () => {
      const lesson = (await e.request(`/lessons/${lessons.quiz}`, e.student)).body.lesson;
      assert.equal(lesson.quizId, quiz); assert.equal(lesson.quizStatus, 'draft');
      assert.equal(lesson.videoAsset, null); assert.equal(lesson.videoStatus, null);
      assert.ok(!/hidden-question-answer|questions|isCorrect|awardedPoints/.test(JSON.stringify(lesson)));
      const missing = (await e.request(`/lessons/${lessons.noquiz}`, e.student)).body.lesson;
      assert.equal(missing.quizId, null); assert.equal(missing.quizStatus, null);
      await e.request(`/quizzes/${quiz}`, e.student, 404);
    });
    await t.test('lesson rejects every unsupported selector instead of accepting identity spoofing', async () => {
      for (const query of [`studentId=${second.id}`, 'role=admin', 'asOf=2026-11-18', 'x[y]=z']) {
        assert.equal((await e.request(lessonPath + '?' + query, e.student, 400)).body.code, 'INVALID_REQUEST');
      }
    });
    await t.test('course progress reads self only and reuses required-only summary semantics', async () => {
      const body = (await e.request(progressPath, e.student)).body;
      assert.equal(body.studentId, e.student.id); assert.equal(body.enrollmentStatus, 'active');
      assert.deepEqual(body.courseProgress, { requiredLessons: 2, completedLessons: 1, percent: 50, completed: false });
      assert.deepEqual(body.courseProgress, (await e.request(`/courses/${course}`, e.student)).body.courseProgress);
      assert.deepEqual((await e.request(`/courses/${empty}/progress`, e.student)).body.courseProgress,
        { requiredLessons: 0, completedLessons: 0, percent: 0, completed: false });
      assert.equal((await e.request(progressPath, completed)).body.enrollmentStatus, 'completed');
      for (const actor of [dropped, absent]) await e.request(progressPath, actor, 403);
      for (const id of [e.student.id, second.id]) await e.request(progressPath + '?studentId=' + id, e.student, 400);
    });
    await t.test('privileged progress requires a student enrolled in this course without filtering target account status', async () => {
      for (const actor of [e.instructor, e.admin]) {
        await e.request(progressPath, actor, 400);
        const body = (await e.request(progressPath + '?studentId=' + e.student.id, actor)).body;
        assert.equal(body.studentId, e.student.id); assert.equal(body.courseProgress.percent, 50);
        await e.request(progressPath + '?studentId=' + suspended.id, actor);
        for (const id of [randomUUID(), absent.id, dropped.id, e.instructor.id, e.admin.id]) {
          await e.request(progressPath + '?studentId=' + id, actor, 404);
        }
      }
      for (const query of ['', '?studentId=' + randomUUID(), '?studentId=' + e.student.id]) {
        await e.request(progressPath + query, e.other, 403);
      }
    });
    await t.test('progress rejects malformed, repeated and unknown query parameters', async () => {
      for (const query of ['studentId=', 'studentId=invalid', `studentId=${e.student.id}&studentId=${second.id}`,
        `studentId[]=${e.student.id}`, 'page=1', 'limit=20', 'role=admin', 'asOf=2020-01-01']) {
        const response = await e.request(progressPath + '?' + query, e.instructor, 400);
        assert.ok(['INVALID_REQUEST', 'INVALID_UUID'].includes(response.body.code));
        assert.equal(response.headers.get('x-request-id'), response.body.requestId);
      }
    });
    await t.test('core reads remain available with advanced Analytics disabled', async () => {
      await e.start(false);
      try { await e.request(lessonPath, e.student); await e.request(progressPath, e.student); }
      finally { await e.start(); }
    });
    await t.test('all sixteen tables remain byte-equivalent after every preceding GET', async () => {
      assert.deepEqual(await inventory(), initial);
    });
    await t.test('draft visibility differs correctly for lesson read and owner progress', async () => {
      await db.query("UPDATE courses SET status='draft' WHERE id=$1", [course]);
      const before = await inventory();
      try {
        for (const actor of [e.student, second, e.other]) await e.request(lessonPath, actor, 404);
        await e.request(lessonPath, e.instructor); await e.request(lessonPath, e.admin);
        await e.request(progressPath, e.student, 404);
        await e.request(progressPath + '?studentId=' + e.student.id, e.other, 403);
        for (const actor of [e.instructor, e.admin]) await e.request(progressPath + '?studentId=' + e.student.id, actor);
        assert.deepEqual(await inventory(), before);
      } finally { await db.query("UPDATE courses SET status='published' WHERE id=$1", [course]); }
    });
    await t.test('authorization, content and progress use the same snapshot across a concurrent revocation', async () => {
      let changed = false;
      const observed = { connect: async () => {
        const client = await e.reader.connect();
        return { release: error => client.release(error), query: async (sql, params) => {
          const result = await client.query(sql, params);
          if (!changed && sql.includes('SELECT l.id, m.course_id')) {
            changed = true;
            await db.query("UPDATE enrollments SET status='dropped' WHERE course_id=$1 AND student_id=$2", [course, e.student.id]);
            await db.query("UPDATE lessons SET content='Changed after snapshot' WHERE id=$1", [lessons.ready]);
          }
          return result;
        } };
      } };
      try {
        const result = await readLesson(observed, lessons.ready, e.student);
        assert.equal(changed, true); assert.equal(result.lesson.content, 'Approved lesson content');
        await e.request(lessonPath, e.student, 403);
      } finally {
        await db.query("UPDATE enrollments SET status='active' WHERE course_id=$1 AND student_id=$2", [course, e.student.id]);
        await db.query("UPDATE lessons SET content='Approved lesson content' WHERE id=$1", [lessons.ready]);
      }
    });
  } finally { await e.close(); }
});
