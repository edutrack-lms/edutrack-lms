'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { seedDemo } = require('../../scripts/seed-sprint5-demo');
const { id, buildFixture } = require('../../scripts/lib/sprint5-demo-data');
const url = process.env.QUIZ_TEST_DATABASE_URL || (process.env.CI === 'true' ? process.env.DATABASE_URL : null);
async function isolated(action) {
  const { Pool } = require('pg');
  const control = new Pool({ connectionString: url });
  const schema = 's5_demo_' + randomUUID().replaceAll('-', '');
  const db = new Pool({ connectionString: url, options: `-c search_path=${schema},public`, max: 4 });
  try {
    await control.query(`CREATE SCHEMA ${schema}`);
    for (const file of ['001_init_schema.sql','002_auth_hardening.sql','003_course_content_fields.sql','004_video_progress_constraints.sql','005_quiz_engine.sql'])
      await db.query(readFileSync(path.join(__dirname, '../../migrations', file), 'utf8'));
    const expectedDatabase = (await db.query('SELECT current_database() AS name')).rows[0].name;
    await action(db, { expectedDatabase, videoUrl: 'https://example.test/demo.mp4', duration: 600, password: 'OnlyForIsolatedTest123!' });
  } finally {
    await db.end();
    try { await control.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`); } finally { await control.end(); }
  }
}
async function snapshot(db) {
  const result = {};
  for (const table of [...new Set(buildFixture('https://example.test/demo.mp4',600).rows.map(r => r.table))])
    result[table] = (await db.query(`SELECT * FROM ${table} ORDER BY ${table === 'answer_options' ? 'answer_id,option_id' : 'id'}`)).rows;
  return result;
}
test('demo seed is atomic, idempotent and compatible with quiz/progress services', { skip: !url }, async t => {
  await isolated(async (db, config) => {
    const unrelated = (await db.query("INSERT INTO users(name,email,password_hash,role) VALUES('Unrelated','unrelated@example.test','untouched','student') RETURNING *")).rows[0];
    await t.test('wrong database guard makes no writes', async () => {
      const before = await snapshot(db);
      await assert.rejects(seedDemo(db, { ...config, expectedDatabase: config.expectedDatabase + '_wrong' }), { code: 'SEED_WRONG_DATABASE' });
      assert.deepEqual(await snapshot(db), before);
    });
    await t.test('injected failure rolls back all seed rows', async () => {
      const before = await snapshot(db);
      try {
        await db.query("CREATE FUNCTION reject_demo() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test failure'; END $$");
        await db.query('CREATE TRIGGER reject_demo BEFORE INSERT ON answer_options FOR EACH ROW EXECUTE FUNCTION reject_demo()');
        await assert.rejects(seedDemo(db, config));
        assert.deepEqual(await snapshot(db), before);
      } finally {
        await db.query('DROP TRIGGER IF EXISTS reject_demo ON answer_options');
        await db.query('DROP FUNCTION IF EXISTS reject_demo()');
      }
    });
    await t.test('two concurrent seeds create one dataset; rerun and verify preserve everything', async () => {
      const results = await Promise.all([seedDemo(db, config), seedDemo(db, config)]);
      assert.deepEqual(results.map(r => r.action).sort(), ['already-present-preserved','created']);
      const before = await snapshot(db);
      await seedDemo(db, { ...config, password: 'DifferentPasswordNotApplied!' });
      await seedDemo(db, config, { verifyOnly: true });
      assert.deepEqual(await snapshot(db), before);
      assert.deepEqual((await db.query('SELECT * FROM users WHERE id=$1',[unrelated.id])).rows[0], unrelated);
    });
    await t.test('real service reads match documented initial metrics and result disclosure', async () => {
      const { analytics, summary, myCourses } = require('../services/course-summary.service');
      const quiz = require('../services/quiz.service');
      const { verifyPassword } = require('../services/password.service');
      const hash = (await db.query('SELECT password_hash FROM users WHERE id=$1',[id('user/new')])).rows[0].password_hash;
      assert.equal(await verifyPassword(config.password, hash), true);
      const stats = await analytics(db, id('course'), { id:id('user/instructor'), role:'instructor' },1,20);
      assert.equal(stats.totalStudents,5); assert.equal(stats.submittedStudentQuizPairs,3);
      assert.equal(stats.averageScore,83.33); assert.equal(stats.passRate,66.67);
      for (const [key, pct] of [['new',0],['active',0],['failed',50],['passed',100],['sticky',100]])
        assert.equal((await summary(db,id('course'),id(`user/${key}`))).percent,pct);
      const sticky = {id:id('user/sticky'),role:'student'};
      assert.equal((await myCourses(db,sticky,1,20)).items[0].latestQuizResult.score,0);
      const failed = await quiz.getResult(db,id('submission/failed/1'),{id:id('user/failed'),role:'student'});
      assert.equal(failed.passed,false); assert.equal(failed.answersRevealed,false);
      const old = await quiz.getResult(db,id('submission/sticky/2'),sticky);
      assert.equal(old.passed,false); assert.equal(old.answersRevealed,true);
      await assert.rejects(quiz.start(db,id('quiz'),{id:id('user/outsider'),role:'student'}), {code:'FORBIDDEN'});
    });
    await t.test('editor create/update/publish survive rerun and preserve reference analytics', async () => {
      const quiz = require('../services/quiz.service');
      const { analytics } = require('../services/course-summary.service');
      const actor = { id: id('user/instructor'), role: 'instructor' };
      const editor = buildFixture(config.videoUrl, config.duration).editor;
      const stats = await analytics(db, id('course'), actor, 1, 20);
      const input = { title: 'Edited through service', maxAttempts: 2, questions: [{
        text: '1 + 1?', type: 'single', points: 1,
        options: [{ text: '2', isCorrect: true }, { text: '3', isCorrect: false }]
      }] };
      const draft = await quiz.read(db, editor.draftQuizId, actor);
      assert.equal(draft.status, 'draft');
      assert.equal(draft.questions.length, 0);
      await assert.rejects(quiz.mutate(db, draft.id, null, actor, 'publish'), { code: 'INVALID_QUIZ' });
      const created = await quiz.create(db, editor.emptyLessonId, input, actor);
      assert.equal(created.status, 'draft');
      await quiz.mutate(db, draft.id, input, actor, 'update');
      for (const quizId of [created.id, draft.id])
        assert.equal((await quiz.mutate(db, quizId, null, actor, 'publish')).status, 'published');
      const before = await snapshot(db);
      assert.equal((await seedDemo(db, config)).action, 'already-present-preserved');
      assert.equal((await seedDemo(db, config, { verifyOnly: true })).action, 'verified');
      assert.deepEqual(await snapshot(db), before);
      assert.deepEqual(await analytics(db, id('course'), actor, 1, 20), stats);
      assert.equal((await db.query('SELECT count(*)::int AS n FROM submissions WHERE quiz_id=ANY($1::uuid[])', [[created.id, draft.id]])).rows[0].n, 0);
    });
    await t.test('real demo activity survives a seed rerun' , async () => {
      const quiz = require('../services/quiz.service');
      const actor = {id:id('user/active'),role:'student'};
      const started = await quiz.start(db,id('quiz'),actor);
      assert.equal(started.created,false); assert.equal(started.attempt.id,id('submission/active/1'));
      const result = await quiz.submit(db,started.attempt.id,{answers:[
        {questionId:id('question/single'),selectedOptionIds:[id('option/single/4')]},
        {questionId:id('question/multiple'),selectedOptionIds:[id('option/multiple/2'),id('option/multiple/4')]}
      ]},actor);
      assert.equal(result.passed,true);
      const before = await snapshot(db);
      await seedDemo(db,config);
      assert.deepEqual(await snapshot(db),before);
    });
    await t.test('missing or modified baseline rows are reported without repair/deletion', async () => {
      await db.query('UPDATE courses SET title=$2 WHERE id=$1',[id('course'),'Edited by demo user']);
      const before = await snapshot(db);
      await assert.rejects(seedDemo(db,config),{code:'SEED_DATA_CONFLICT'});
      assert.deepEqual(await snapshot(db),before);
      await db.query('UPDATE courses SET title=$2 WHERE id=$1',[id('course'),'[S5 DEMO v1] Quiz, progress & dashboard']);
      await db.query('DELETE FROM lesson_progress WHERE id=$1',[id('progress/active/optional')]);
      const partial = await snapshot(db);
      await assert.rejects(seedDemo(db,config),{code:'SEED_PARTIAL_DATA'});
      assert.deepEqual(await snapshot(db),partial);
    });
  });
});
