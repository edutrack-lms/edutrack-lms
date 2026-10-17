// BE-PROGRESS-02 implementation draft for Tài's QA review.
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { findCourseWithContent } = require('../services/course.service');

const courseId = randomUUID();
const studentId = randomUUID();
const modules = [0, 1].map((order_index) => ({ id: randomUUID(), course_id: courseId, order_index }));
const lessons = ['video', 'quiz', 'video'].map((type, i) => ({
  id: randomUUID(), module_id: modules[i === 2 ? 1 : 0].id, type, order_index: i
}));
const saved = { lesson_id: lessons[0].id, percent: '92.00', completed: true, last_position: 60 };

function fixture({ rows = [saved], items = lessons, moduleRows = modules, missing = false, failure } = {}) {
  const calls = [];
  const db = { async query(sql, values) {
    calls.push({ sql, values });
    if (sql.includes('FROM courses WHERE')) return { rows: missing ? [] : [{ id: courseId, status: 'published' }] };
    if (sql.includes('FROM modules WHERE')) return { rows: moduleRows };
    if (sql.includes('FROM lessons WHERE')) return { rows: items.filter((row) => row.module_id === values[0]) };
    if (sql.includes('SELECT count(*)::int AS total')) return { rows: [{total:items.length,done:0}] };
    if (sql.includes('FROM quizzes')) return { rows: [] };
    if (sql.includes('FROM video_assets')) return { rows: [] };
    if (sql.includes('FROM lesson_progress')) {
      if (failure) throw failure;
      return { rows };
    }
    assert.fail(`Unexpected query: ${sql}`);
  } };
  return { db, calls, progressCalls: () => calls.filter(({ sql }) => sql.includes('FROM lesson_progress')) };
}

test('resume preserves stored max percent, sticky completed and lower lastPosition', async () => {
  const { db, calls } = fixture();
  const result = await findCourseWithContent(db, courseId, true, studentId);
  assert.deepEqual(result.modules[0].lessons[0].progress, { percent: 92, completed: true, lastPosition: 60 });
  assert.equal(result.modules[0].lessons[1].progress, null);
  assert.equal(result.modules[1].lessons[0].progress, null);
  assert.equal(result.modules[0].lessons[0].videoAsset, null, 'history does not imply media readiness');
  assert.equal(calls.some(({ sql }) => /\b(INSERT|UPDATE|DELETE)\b/.test(sql)), false);
  assert.equal(JSON.stringify(result).includes('last_position'), false);
});

test('rounded 90 percent with completed=false is returned without recalculation', async () => {
  const { db } = fixture({ rows: [{ ...saved, percent: '90.00', completed: false, last_position: 89999 }] });
  const result = await findCourseWithContent(db, courseId, true, studentId);
  assert.deepEqual(result.modules[0].lessons[0].progress, { percent: 90, completed: false, lastPosition: 89999 });
});

test('one batch query binds authenticated student and only current-course lesson IDs (video and quiz)', async () => {
  const { db, progressCalls } = fixture({ rows: [saved, {
    lesson_id: lessons[2].id, percent: '12.50', completed: false, last_position: 75
  }] });
  const result = await findCourseWithContent(db, courseId, true, studentId);
  assert.equal(progressCalls().length, 1);
  assert.deepEqual(progressCalls()[0].values, [studentId, lessons.map(l=>l.id)]);
  assert.match(progressCalls()[0].sql, /student_id = \$1 AND lesson_id = ANY\(\$2::uuid\[\]\)/);
  assert.deepEqual(result.modules.map((m) => m.id), modules.map((m) => m.id));
  assert.deepEqual(result.modules[0].lessons.map((l) => l.id), [lessons[0].id, lessons[1].id]);
  assert.deepEqual(result.modules[1].lessons[0].progress, { percent: 12.5, completed: false, lastPosition: 75 });
});

test('public content or absent student context never queries or exposes progress', async () => {
  for (const [includeContent, identity] of [[false, studentId], [false, null], [true, null]]) {
    const { db, progressCalls } = fixture();
    const result = await findCourseWithContent(db, courseId, includeContent, identity);
    assert.equal(progressCalls().length, 0);
    assert.ok(result.modules.flatMap((m) => m.lessons).every((l) => l.progress === null));
  }
});

test('missing history stays null while an explicitly saved zero stays an object', async () => {
  for (const rows of [[], [{ ...saved, percent: '0.00', completed: false, last_position: 0 }]]) {
    const { db } = fixture({ rows });
    const result = await findCourseWithContent(db, courseId, true, studentId);
    assert.deepEqual(result.modules[0].lessons[0].progress,
      rows.length ? { percent: 0, completed: false, lastPosition: 0 } : null);
  }
});

test('missing course and empty modules/lessons need no lesson progress query', async () => {
  for (const options of [{ missing: true }, { moduleRows: [] }, { items: [] }]) {
    const { db, progressCalls } = fixture(options);
    const result = await findCourseWithContent(db, courseId, true, studentId);
    if (options.missing) assert.equal(result, null);
    else assert.ok(result);
    assert.equal(progressCalls().length, 0);
  }
});

test('progress query error propagates rather than pretending the student has no history', async () => {
  const failure = new Error('test-only database failure');
  const { db } = fixture({ failure });
  await assert.rejects(findCourseWithContent(db, courseId, true, studentId), (error) => error === failure);
});
