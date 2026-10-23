const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const quiz = require('../services/quiz.service');

// Issue #36: disposable local/CI database only, following the existing test convention.
const url = process.env.QUIZ_TEST_DATABASE_URL || (process.env.CI === 'true' ? process.env.DATABASE_URL : null);

async function snapshot(db) {
  const result = {};
  for (const table of ['answers', 'answer_options', 'submissions', 'lesson_progress', 'enrollments']) {
    const order = table === 'answer_options' ? 'answer_id,option_id' : 'id';
    result[table] = (await db.query(`SELECT * FROM ${table} ORDER BY ${order}`)).rows;
  }
  return result;
}

for (const stage of [
  { table: 'lesson_progress', event: 'INSERT', description: 'progress insert after answers/options and score' },
  { table: 'enrollments', event: 'UPDATE', description: 'enrollment update after progress was written' },
]) {
  test(`#36 submit fully rolls back on ${stage.description}; retry commits all records`, { skip: !url }, async () => {
    const schema = 'issue36_acid_' + randomUUID().replaceAll('-', '');
    const control = new Pool({ connectionString: url });
    const db = new Pool({ connectionString: url, options: `-c search_path=${schema},public` });
    let created = false;
    try {
      await control.query(`CREATE SCHEMA ${schema}`);
      created = true;
      for (const file of ['001_init_schema.sql', '002_auth_hardening.sql', '003_course_content_fields.sql',
        '004_video_progress_constraints.sql', '005_quiz_engine.sql'])
        await db.query(readFileSync(path.join(__dirname, '../../migrations', file), 'utf8'));

      const instructor = (await db.query(`INSERT INTO users(name,email,password_hash,role)
        VALUES('Instructor','instructor@acid36.test','test-only','instructor') RETURNING id,role`)).rows[0];
      const student = (await db.query(`INSERT INTO users(name,email,password_hash,role)
        VALUES('Student','student@acid36.test','test-only','student') RETURNING id,role`)).rows[0];
      const course = (await db.query(`INSERT INTO courses(title,instructor_id,status)
        VALUES('Issue 36 isolated fixture',$1,'published') RETURNING id`, [instructor.id])).rows[0];
      const module = (await db.query("INSERT INTO modules(course_id,title,order_index) VALUES($1,'Module',0) RETURNING id", [course.id])).rows[0];
      const lesson = (await db.query(`INSERT INTO lessons(module_id,title,type,required,order_index)
        VALUES($1,'Required quiz','quiz',true,0) RETURNING id`, [module.id])).rows[0];
      await db.query('INSERT INTO enrollments(student_id,course_id) VALUES($1,$2)', [student.id, course.id]);
      const definition = await quiz.create(db, lesson.id, {
        title: 'Atomic submit', maxAttempts: 3, questions: [
          { text: 'Single', type: 'single', points: 5, options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: false }] },
          { text: 'Multiple', type: 'multiple', points: 5, options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: true }, { text: 'C', isCorrect: false }] },
        ],
      }, instructor);
      const published = await quiz.mutate(db, definition.id, null, instructor, 'publish');
      const body = { answers: published.questions.map(question => ({ questionId: question.id,
        selectedOptionIds: question.options.filter(option => option.isCorrect).map(option => option.id) })) };
      const attempt = (await quiz.start(db, definition.id, student)).attempt;
      const before = await snapshot(db);
      assert.equal(before.submissions[0].status, 'in_progress');
      assert.equal(before.submissions[0].score, null);
      assert.equal(before.answers.length, 0);
      assert.equal(before.answer_options.length, 0);
      assert.equal(before.lesson_progress.length, 0);
      assert.equal(before.enrollments[0].status, 'active');

      try {
        await db.query("CREATE FUNCTION reject_acid36() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated issue36 failure'; END $$");
        await db.query(`CREATE TRIGGER reject_acid36 BEFORE ${stage.event} ON ${stage.table} FOR EACH ROW EXECUTE FUNCTION reject_acid36()`);
        await assert.rejects(quiz.submit(db, attempt.id, body, student), { code: 'P0001' });
        assert.deepEqual(await snapshot(db), before,
          'answers, answer_options, submission score/status/time, progress and enrollment must all match the pre-submit state');
      } finally {
        try { await db.query(`DROP TRIGGER IF EXISTS reject_acid36 ON ${stage.table}`); }
        finally { await db.query('DROP FUNCTION IF EXISTS reject_acid36()'); }
      }

      const result = await quiz.submit(db, attempt.id, body, student);
      assert.equal(result.score, 100);
      assert.equal(result.passed, true);
      const after = await snapshot(db);
      assert.equal(after.answers.length, 2);
      assert.equal(after.answer_options.length, 3);
      assert.equal(after.submissions[0].status, 'submitted');
      assert.equal(Number(after.submissions[0].score), 100);
      assert.ok(after.submissions[0].submitted_at);
      assert.equal(after.lesson_progress.length, 1);
      assert.equal(Number(after.lesson_progress[0].percent), 100);
      assert.equal(after.lesson_progress[0].completed, true);
      assert.equal(after.enrollments[0].status, 'completed');
      assert.ok(after.enrollments[0].completed_at);
    } finally {
      await db.end();
      try { if (created) await control.query(`DROP SCHEMA ${schema} CASCADE`); }
      finally { await control.end(); }
    }
  });
}
