// BE-PROGRESS-01 implementation draft for Tài's QA review.
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { validateProgressInput, calculateProgress, updateLessonProgress } = require('../services/progress.service');
const { writeLog } = require('../routes/progress.routes');

const lessonId = randomUUID();
const student = { id: randomUUID(), role: 'student' };
const courseId = randomUUID();
const assetId = randomUUID();

test('watchedSeconds must be an integer within PostgreSQL INTEGER bounds', () => {
  for (const value of [0, 539, 540, 2147483647]) assert.equal(validateProgressInput({ watchedSeconds: value }), value);
  for (const body of [null, [], {}, 7, '540', ...[-1, 1.5, '540', null, Infinity, NaN, 2147483648]
    .map((watchedSeconds) => ({ watchedSeconds }))]) {
    assert.throws(() => validateProgressInput(body), { code: 'INVALID_PROGRESS', status: 400 });
  }
  assert.equal(validateProgressInput({ watchedSeconds: 10, totalSeconds: 1, studentId: 'untrusted', completed: true }), 10);
});

test('completion uses raw ratio, not the rounded percent', () => {
  for (const [watched, percent, completed] of [[0, 0, false], [539, 89.83, false],
    [540, 90, true], [541, 90.17, true], [600, 100, true]]) {
    assert.deepEqual(calculateProgress(watched, 600), { percent, completed, lastPosition: watched });
  }
  assert.deepEqual(calculateProgress(89999, 100000), { percent: 90, completed: false, lastPosition: 89999 });
  assert.equal(calculateProgress(90000, 100000).completed, true);
  assert.equal(calculateProgress(2147483647, 2147483647).percent, 100);
  for (const duration of [0, -1, '600', Infinity, 2147483648]) {
    assert.throws(() => calculateProgress(0, duration), { code: 'INVALID_PROGRESS' });
  }
  for (const watched of [-1, 601, 1.5, '20']) {
    assert.throws(() => calculateProgress(watched, 600), { code: 'INVALID_PROGRESS' });
  }
});

function fixture(options = {}) {
  const calls = [];
  const failure = new Error('test DB failure');
  const releaseCalls = [];
  const client = { async query(sql, values) {
    calls.push({ sql, values });
    if (options.failAt && sql.includes(options.failAt)) throw failure;
    if (sql === 'ROLLBACK' && options.rollbackFails) throw new Error('rollback failed');
    if (sql.includes('SELECT count(*)::int AS total')) return { rows: [{total:1,done:0}] };
    if (sql.includes('FROM lessons l')) return { rows: options.missingLesson ? [] :
      [{ type: options.type || 'video', course_id: courseId, course_status: options.courseStatus || 'published' }] };
    if (sql.includes('FROM enrollments')) return { rows: options.noEnrollment ? [] : [{ status: options.enrollment || 'active' }] };
    if (sql.includes('FROM video_assets')) return { rows: options.noAsset ? [] :
      [{ id: assetId, status: options.assetStatus || 'ready', duration: options.duration ?? 600 }] };
    if (sql.includes('SELECT completed')) return { rows: options.previous === undefined ? [] : [{ completed: options.previous }] };
    if (sql.includes('INSERT INTO lesson_progress')) return { rows: [options.saved ||
      { percent: String(values[2]), completed: values[3], last_position: values[4] }] };
    return { rows: [] };
  }, release(error) { releaseCalls.push(error); } };
  const db = { async connect() { return client; }, query() { assert.fail('Use the transaction client, not pool.query'); } };
  return { db, calls, failure, releaseCalls };
}

test('role, UUID and payload fail before opening a database transaction', async () => {
  const db = { connect() { assert.fail('Must not connect'); } };
  for (const role of ['admin', 'instructor', undefined]) {
    await assert.rejects(updateLessonProgress(db, lessonId, { watchedSeconds: 540 }, { ...student, role }), { code: 'FORBIDDEN' });
  }
  await assert.rejects(updateLessonProgress(db, 'invalid', { watchedSeconds: 540 }, student), { code: 'INVALID_UUID' });
  await assert.rejects(updateLessonProgress(db, lessonId, {}, student), { code: 'INVALID_PROGRESS' });
});

test('trusted identity/duration and one transaction produce numeric response after commit', async () => {
  const mock = fixture();
  const result = await updateLessonProgress(mock.db, lessonId,
    { watchedSeconds: 540, totalSeconds: 1, duration: 1, studentId: randomUUID() }, student);
  assert.deepEqual(result.progress, { percent: 90, completed: true, lastPosition: 540 });
  assert.equal(result.completedNow, true);
  assert.deepEqual(result.context, { studentId: student.id, courseId, lessonId,
    videoAssetId: assetId, currentTime: 540, duration: 600, positionPercent: 90 });
  const upsert = mock.calls.find(({ sql }) => sql.includes('INSERT INTO lesson_progress'));
  assert.deepEqual(upsert.values, [student.id, lessonId, 90, true, 540]);
  assert.match(upsert.sql, /GREATEST\(lesson_progress.percent, EXCLUDED.percent\)/);
  assert.match(upsert.sql, /lesson_progress.completed OR EXCLUDED.completed/);
  assert.equal(mock.calls[0].sql, 'BEGIN');
  assert.equal(mock.calls.at(-1).sql, 'COMMIT');
  assert.equal(mock.releaseCalls.length, 1);
});

test('sticky completion response does not generate another completion transition', async () => {
  const mock = fixture({ previous: true, saved: { percent: '92.00', completed: true, last_position: 60 } });
  const result = await updateLessonProgress(mock.db, lessonId, { watchedSeconds: 60 }, student);
  assert.deepEqual(result.progress, { percent: 92, completed: true, lastPosition: 60 });
  assert.equal(result.completedNow, false);
  assert.equal(result.context.positionPercent, 10);
});

for (const [name, options, code] of [
  ['missing lesson', { missingLesson: true }, 'NOT_FOUND'],
  ['draft course', { courseStatus: 'draft' }, 'NOT_FOUND'],
  ['no enrollment', { noEnrollment: true }, 'FORBIDDEN'],
  ['dropped enrollment', { enrollment: 'dropped' }, 'FORBIDDEN'],
  ['quiz', { type: 'quiz' }, 'INVALID_PROGRESS'],
  ['missing asset', { noAsset: true }, 'INVALID_PROGRESS'],
  ['processing asset', { assetStatus: 'processing' }, 'INVALID_PROGRESS'],
  ['failed asset', { assetStatus: 'failed' }, 'INVALID_PROGRESS'],
  ['zero duration', { duration: 0 }, 'INVALID_PROGRESS'],
  ['position above duration', { duration: 10 }, 'INVALID_PROGRESS']
]) {
  test(`${name} rolls back without writing progress`, async () => {
    const mock = fixture(options);
    await assert.rejects(updateLessonProgress(mock.db, lessonId, { watchedSeconds: 540 }, student), { code });
    assert.equal(mock.calls.some(({ sql }) => sql.includes('INSERT INTO lesson_progress')), false);
    assert.equal(mock.calls.at(-1).sql, 'ROLLBACK');
    assert.equal(mock.releaseCalls.length, 1);
  });
}

for (const failAt of ['BEGIN', 'SELECT status FROM enrollments', 'INSERT INTO lesson_progress', 'COMMIT']) {
  test(`failure at ${failAt} rolls back if begun and releases the client`, async () => {
    const mock = fixture({ failAt });
    await assert.rejects(updateLessonProgress(mock.db, lessonId, { watchedSeconds: 540 }, student), (error) => error === mock.failure);
    assert.equal(mock.calls.some(({ sql }) => sql === 'ROLLBACK'), failAt !== 'BEGIN');
    assert.equal(mock.releaseCalls.length, 1);
  });
}

test('failed rollback discards connection without replacing original error', async () => {
  const mock = fixture({ failAt: 'INSERT INTO lesson_progress', rollbackFails: true });
  await assert.rejects(updateLessonProgress(mock.db, lessonId, { watchedSeconds: 540 }, student), (error) => error === mock.failure);
  assert.ok(mock.releaseCalls[0]);
});

test('log-only sink tolerates synchronous and asynchronous failures', async () => {
  const event = { eventName: 'video_progress_updated' };
  assert.doesNotThrow(() => writeLog({ info() { throw new Error('sink down'); } }, 'info', event));
  assert.doesNotThrow(() => writeLog({ info: () => Promise.reject(new Error('sink down')) }, 'info', event));
  await new Promise((resolve) => setImmediate(resolve));
  let recorded;
  writeLog({ info(value) { recorded = value; } }, 'info', event);
  assert.deepEqual(JSON.parse(recorded), event);
});
