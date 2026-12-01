const test = require('node:test');
const assert = require('node:assert/strict');
const { readLesson, readCourseProgress } = require('../services/content-read.service');
const courseId = '00000000-0000-4000-8000-000000000001';
const lessonId = '00000000-0000-4000-8000-000000000002';
const user = { id: '00000000-0000-4000-8000-000000000003', role: 'instructor' };
const context = { id: lessonId, course_id: courseId, instructor_id: '00000000-0000-4000-8000-000000000004', status: 'published' };

test('invalid path/query is rejected before acquiring a DB connection', async () => {
  let acquired = 0;
  const db = { connect: async () => { acquired++; throw new Error('must not connect'); } };
  for (const action of [() => readLesson(db, 'invalid', user), () => readLesson(db, lessonId, user, { role: 'admin' }),
    () => readCourseProgress(db, courseId, user, { studentId: [user.id] }),
    () => readCourseProgress(db, courseId, user, { studentId: 'invalid' }),
    () => readCourseProgress(db, courseId, user, { page: '1' })]) {
    await assert.rejects(action, error => error.status === 400);
  }
  assert.equal(acquired, 0);
});

test('forbidden reader never loads content or subject data and returns the connection after rollback', async () => {
  const calls = [], released = [];
  const db = { query: () => { throw new Error('pool queries would lose the snapshot'); }, connect: async () => ({
    query: async sql => { calls.push(sql); return { rows: [context] }; }, release: e => released.push(e),
  }) };
  await assert.rejects(readLesson(db, lessonId, user), { code: 'FORBIDDEN', status: 403 });
  assert.equal(calls[0], 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  assert.equal(calls.at(-1), 'ROLLBACK'); assert.deepEqual(released, [undefined]);
  assert.equal(calls.length, 3);
  calls.length = 0;
  await assert.rejects(readCourseProgress(db, courseId, user), { code: 'FORBIDDEN', status: 403 });
  assert.equal(calls.length, 3); assert.equal(calls.at(-1), 'ROLLBACK');
});

test('driver failures are sanitized and rollback failure destroys the pooled connection', async () => {
  const rollback = new Error('rollback failed'), releases = [];
  const driver = Object.assign(new Error('private SQL and connection detail'), { code: '42P01' });
  const db = { connect: async () => ({ query: async sql => {
    if (sql.startsWith('BEGIN')) return { rows: [] };
    if (sql === 'ROLLBACK') throw rollback;
    throw driver;
  }, release: e => releases.push(e) }) };
  await assert.rejects(readLesson(db, lessonId, user), error => {
    assert.equal(error.code, 'INTERNAL_ERROR'); assert.equal(error.status, 500);
    assert.ok(!/private|SQL|42P01/.test(error.message)); return true;
  });
  assert.deepEqual(releases, [rollback]);
});

test('connect/begin failures do not leak driver details or leave a checked-out client', async () => {
  await assert.rejects(readCourseProgress({ connect: async () => { throw new Error('private driver'); } }, courseId, user),
    { code: 'INTERNAL_ERROR', status: 500 });
  const calls = [], releases = [];
  const db = { connect: async () => ({ query: async sql => { calls.push(sql); throw new Error('private begin'); }, release: e => releases.push(e) }) };
  await assert.rejects(readLesson(db, lessonId, user), { code: 'INTERNAL_ERROR', status: 500 });
  assert.equal(calls.length, 1); assert.deepEqual(releases, [undefined]);
});
