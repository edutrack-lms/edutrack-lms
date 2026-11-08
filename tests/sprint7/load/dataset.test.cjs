const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDataset } = require('./dataset.cjs');
const options = { seed: 'tu_d0', asOf: '2026-11-08T12:00:00Z' };
const data = buildDataset(options);

test('identities stay unique and baseline is exactly 90 students / 10 instructors', () => {
  assert.equal(new Set(data.accounts.map(a => a.id)).size, 1000);
  assert.equal(data.accounts.filter(a => a.role === 'student').length, 900);
  assert.equal(data.accounts.slice(0,100).filter(a => a.role === 'instructor').length, 10);
  const owners = new Map(data.tables.courses.map(c => [c.id, c.instructor_id]));
  const enrollment = new Set(data.tables.enrollments.map(e => `${e.student_id}/${e.course_id}`));
  for (const account of data.accounts) {
    assert.equal(account.courses.length, account.role === 'student' ? 5 : 1);
    assert.equal(new Set(account.courses.map(c => c.id)).size, account.courses.length);
    for (const course of account.courses) {
      if (account.role === 'student') assert.ok(enrollment.has(`${account.id}/${course.id}`));
      else assert.equal(owners.get(course.id), account.id);
    }
  }
  assert.equal(data.counts.enrollments, 4500);
  assert.equal(data.counts.video_assets, 400);
  assert.equal(data.counts.quizzes, 200);
});

test('reset fixture is reproducible; changed time/seed cannot masquerade as same state', () => {
  assert.equal(buildDataset(options).fingerprint, data.fingerprint);
  assert.notEqual(buildDataset({...options, seed:'other'}).fingerprint, data.fingerprint);
  assert.notEqual(buildDataset({...options, asOf:'2026-11-09T12:00:00Z'}).fingerprint, data.fingerprint);
  assert.throws(() => buildDataset({...options, seed:'bad/schema'}));
  assert.throws(() => buildDataset({...options, asOf:'invalid'}));
});

test('stored grades agree with selected options and include lower latest attempts', () => {
  const earned = new Map();
  for (const answer of data.tables.answers) earned.set(answer.submission_id, (earned.get(answer.submission_id)||0)+answer.awarded_points);
  const pairs = new Map();
  for (const submission of data.tables.submissions) {
    assert.equal(submission.score, earned.get(submission.id));
    const key = `${submission.student_id}/${submission.quiz_id}`;
    const attempts = pairs.get(key)||[]; attempts.push(submission); pairs.set(key,attempts);
  }
  assert.ok([...pairs.values()].some(a => a.length === 2 && a[0].score > a[1].score));
  assert.ok([...pairs.values()].some(a => a[0].score === 0));
  assert.ok(pairs.size < 900*5*2); // Unsubmitted pairs remain absent, never fabricated zeros.
});

test('watch inputs distinguish legacy unknown, observed zero and positive elapsed time', () => {
  const rows = data.tables.watch_sessions;
  assert.ok(rows.some(r => r.session_watch_seconds === null && r.tracking_started_at === null));
  assert.ok(rows.some(r => r.session_watch_seconds === 0 && r.tracking_started_at !== null));
  assert.ok(rows.some(r => r.session_watch_seconds > 0));
  assert.ok(rows.every(r => r.max_position >= 0 && r.max_position <= 1200));
  assert.match(data.kind, /not_official_expected_or_playback/);
});
