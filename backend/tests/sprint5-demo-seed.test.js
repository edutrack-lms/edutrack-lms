'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildFixture, id } = require('../../scripts/lib/sprint5-demo-data');
const { configFromEnv } = require('../../scripts/seed-sprint5-demo');
const f = buildFixture('https://example.test/demo.mp4', 600);
test('demo has deterministic identities, resolvable relationships and no duplicate keys', () => {
  assert.deepEqual(f, buildFixture('https://example.test/demo.mp4', 600));
  const keys = f.rows.map(x => x.table + ':' + (x.row.id || `${x.row.answer_id}/${x.row.option_id}`));
  assert.equal(new Set(keys).size, keys.length);
  const ids = new Set(f.rows.filter(x => x.row.id).map(x => x.row.id));
  for (const { row } of f.rows) for (const [key, value] of Object.entries(row))
    if (key.endsWith('_id') && value !== null) assert.ok(ids.has(value), key);
  assert.equal(f.accounts.length, 8);
});
test('demo scores, selections, sticky progress and dashboard expectations agree', () => {
  const rows = table => f.rows.filter(x => x.table === table).map(x => x.row);
  const questions = rows('questions'), options = rows('options');
  const submitted = rows('submissions').filter(s => s.status === 'submitted');
  for (const s of submitted) {
    let earned = 0;
    for (const q of questions) {
      const a = rows('answers').find(a => a.submission_id === s.id && a.question_id === q.id);
      const chosen = rows('answer_options').filter(o => o.answer_id === a.id).map(o => o.option_id).sort();
      const right = options.filter(o => o.question_id === q.id && o.is_correct).map(o => o.id).sort();
      const award = JSON.stringify(chosen) === JSON.stringify(right) ? q.points : 0;
      assert.equal(a.awarded_points, award); earned += award;
    }
    assert.equal(s.score, earned * 50);
  }
  const best = [...new Set(submitted.map(s => s.student_id))].map(student => Math.max(...submitted.filter(s => s.student_id === student).map(s => s.score)));
  assert.equal(Math.round(best.reduce((a,b) => a+b,0) / best.length * 100) / 100, 83.33);
  assert.equal(Math.round(best.filter(n => n >= 60).length / best.length * 10000) / 100, 66.67);
  assert.equal(rows('submissions').find(s => s.id === id('submission/sticky/2')).score, 0);
  assert.equal(rows('lesson_progress').find(p => p.id === id('progress/sticky/quiz')).completed, true);
  for (const [key, expected] of [['new',0],['active',0],['failed',50],['passed',100],['sticky',100]]) {
    const required = rows('lessons').filter(l => l.required);
    const done = required.filter(l => rows('lesson_progress').some(p => p.lesson_id === l.id && p.student_id === id(`user/${key}`) && p.completed));
    assert.equal(done.length / required.length * 100, expected);
  }
});
test('runner requires explicit database, demo confirmation, real URL and duration', () => {
  const env = { SEED_DEMO_CONFIRM: 'local-test-only', SEED_DATABASE_URL: 'postgresql://localhost/test', SEED_EXPECTED_DATABASE: 'test', SEED_DEMO_VIDEO_URL: 'https://example.test/demo.mp4', SEED_DEMO_VIDEO_DURATION: '600' };
  assert.equal(configFromEnv(env).duration, 600);
  for (const change of [{ NODE_ENV: 'production' }, { SEED_EXPECTED_DATABASE: '' }, { SEED_DEMO_CONFIRM: '' }, { SEED_DEMO_VIDEO_URL: 'file:///tmp/a.mp4' }, { SEED_DEMO_VIDEO_DURATION: '0' }, { SEED_DEMO_VIDEO_DURATION: '1.5' }])
    assert.throws(() => configFromEnv({ ...env, ...change }), e => e.code.startsWith('SEED_'));
});

test('editor playground starts editable and isolated from reference metrics', () => {
  const rows = table => f.rows.filter(x => x.table === table).map(x => x.row);
  assert.equal(rows('courses').find(r => r.id === f.editor.courseId).status, 'draft');
  assert.equal(rows('quizzes').some(q => q.lesson_id === f.editor.emptyLessonId), false);
  assert.equal(rows('quizzes').find(q => q.id === f.editor.draftQuizId).status, 'draft');
  assert.equal(rows('questions').some(q => q.quiz_id === f.editor.draftQuizId), false);
  assert.equal(rows('submissions').some(s => s.quiz_id === f.editor.draftQuizId), false);
  assert.equal(rows('enrollments').some(e => e.course_id === f.editor.courseId), false);
  const lessons = rows('lessons').filter(l => l.module_id === f.editor.moduleId);
  assert.equal(lessons.length, 2);
  assert.ok(lessons.every(l => !l.required && l.type === 'quiz'));
});
