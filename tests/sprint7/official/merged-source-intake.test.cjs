'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { build, bases, sourceSha, sourcePath } = require('./merged-source-intake.cjs');
const { compareExpected } = require('../../../scripts/lib/sprint7-expected-comparison.cjs');
const root = path.resolve(__dirname, '../../..');
const document = fs.readFileSync(path.join(root, sourcePath));
const inputs = Object.fromEntries(Object.entries(bases).map(([key,[file]]) => [key,fs.readFileSync(path.join(root,file))]));
test('merged source intake rejects a changed oracle or historical raw artifact', () => {
  assert.throws(() => build(Buffer.concat([document,Buffer.from('\n')]),inputs), /SOURCE_CHANGED/);
  assert.throws(() => build(document,{...inputs,C:Buffer.concat([inputs.C,Buffer.from(' ')])}), /BASE_ARTIFACT_CHANGED/);
});
test('D transcribes ten real rows, preserves two absences and two required lessons', () => {
  const { D } = build(document, inputs), { lessons, lesson_progress: rows, users } = D.raw.tables;
  assert.deepEqual(lessons.map(l=>l.required),[true,true,false]);
  assert.equal(rows.length,10);
  assert.ok(!rows.some(r=>r.student_id===users[4].id && r.lesson_id===lessons[0].id));
  assert.ok(!rows.some(r=>r.student_id===users[5].id && r.lesson_id===lessons[1].id));
  assert.deepEqual(users.slice(1).map(u=>rows.filter(r=>r.student_id===u.id&&r.completed).length),[0,1,1,0,1,2]);
  assert.equal(rows.find(r=>r.student_id===users[2].id&&r.lesson_id===lessons[0].id).percent,95);
});
test('C transcribes tracking source and canonical module without claiming grading', () => {
  const { C } = build(document,inputs), t=C.raw.tables;
  assert.equal(t.modules[0].id,'c1000000-0000-4000-8000-000000000000');
  assert.ok(t.lessons.every(l=>l.module_id===t.modules[0].id));
  assert.equal(t.questions[0].id,'cbd91926-dc90-42fb-8d3a-89e1f580e1a6');
  assert.deepEqual(t.watch_sessions.map(r=>r.tracking_started_at.slice(11,16)),['13:00','13:10','13:20','13:30','13:40','13:55','13:00']);
  assert.equal(t.watch_sessions[5].session_watch_seconds,0);
  assert.equal(t.options,undefined);
});
test('source expectations retain D progress and microseconds, transcription remains unapproved', () => {
  const packs=build(document,inputs);
  for(const p of Object.values(packs)) {
    assert.equal(p.raw.independentFromImplementation,false);
    assert.equal(p.source.transcriptionPeerReview,'PENDING');
  }
  const fields=packs.D.expected.cases.filter(c=>c.pointer.includes('/courseProgress/'));
  assert.equal(fields.length,20);
  const timestamp=packs.D.expected.cases.find(c=>c.pointer.endsWith('/enrolledAt'));
  assert.match(timestamp.expected,/\.000000Z$/);
  // Negative control: no timestamp truncation and no partial object match.
  const bodyCase=packs.D.expected.cases.find(c=>c.id.endsWith('-BODY'));
  const expected={...packs.D.expected,cases:[bodyCase]};
  const actual={version:1,productSha:sourceSha,rawInputSha256:expected.rawInputSha256,asOf:expected.asOf,
    data:{api:{'S7-D-RISK':{body:structuredClone(bodyCase.expected)}}}};
  assert.equal(compareExpected(expected,actual).counts.fail,0);
  actual.data.api['S7-D-RISK'].body.items[0].enrolledAt=timestamp.expected.replace('.000000Z','.000Z');
  assert.equal(compareExpected(expected,actual).counts.fail,1);
  actual.data.api['S7-D-RISK'].body=structuredClone(bodyCase.expected);
  actual.data.api['S7-D-RISK'].body.items[0].metrics.courseProgress.percent=99;
  assert.equal(compareExpected(expected,actual).counts.fail,1);
});
