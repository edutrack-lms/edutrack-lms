const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const url = process.env.QUIZ_TEST_DATABASE_URL || (process.env.CI === 'true' ? process.env.DATABASE_URL : null);
test('005 upgrades existing quiz history without losing selections; safe rerun', { skip: !url }, async () => {
    const schema = 's5_upgrade_' + randomUUID().replaceAll('-', '');
    const control = new Pool({ connectionString: url });
    const db = new Pool({ connectionString: url, options: `-c search_path=${schema},public` });
    try {
        await control.query(`CREATE SCHEMA ${schema}`);
        for (const f of ['001_init_schema.sql', '002_auth_hardening.sql', '003_course_content_fields.sql', '004_video_progress_constraints.sql'])
            await db.query(readFileSync(path.join(__dirname, '../../migrations', f), 'utf8'));
        const u = (await db.query("INSERT INTO users(name,email,password_hash,role) VALUES('U','upgrade@test','x','instructor') RETURNING id")).rows[0].id;
        const c = (await db.query("INSERT INTO courses(title,instructor_id) VALUES('C',$1) RETURNING id", [u])).rows[0].id;
        const m = (await db.query("INSERT INTO modules(course_id,title,order_index) VALUES($1,'M',0) RETURNING id", [c])).rows[0].id;
        const l = (await db.query("INSERT INTO lessons(module_id,title,type,order_index) VALUES($1,'L','quiz',0) RETURNING id", [m])).rows[0].id;
        const q = (await db.query("INSERT INTO quizzes(lesson_id,title) VALUES($1,'Q') RETURNING id", [l])).rows[0].id;
        const question = (await db.query("INSERT INTO questions(quiz_id,text,points,order_index) VALUES($1,'Question',1,0) RETURNING id", [q])).rows[0].id;
        const option = (await db.query("INSERT INTO options(question_id,text,is_correct) VALUES($1,'A',true) RETURNING id", [question])).rows[0].id;
        const s = (await db.query("INSERT INTO submissions(quiz_id,student_id,attempt_no,status,score,submitted_at) VALUES($1,$2,1,'submitted',100,now()) RETURNING *", [q, u])).rows[0];
        // Seed a real pre-005 answer before answer_options even exists.
        const legacyAnswer = (await db.query('INSERT INTO answers(submission_id,question_id,selected_option_id,awarded_points) VALUES($1,$2,$3,1) RETURNING *', [s.id, question, option])).rows[0];
        assert.equal(legacyAnswer.selected_option_id, option);
        assert.equal((await db.query('SELECT to_regclass($1)::text AS name', [`${schema}.answer_options`])).rows[0].name, null);
        const migration = readFileSync(path.join(__dirname, '../../migrations/005_quiz_engine.sql'), 'utf8');
        await db.query(migration);
        const backfilled = [{ answer_id: legacyAnswer.id, option_id: option }];
        assert.deepEqual((await db.query('SELECT * FROM answer_options WHERE answer_id=$1', [legacyAnswer.id])).rows, backfilled,
            'the first migration must backfill the previously seeded selection');
        await db.query(migration);
        assert.deepEqual((await db.query('SELECT * FROM submissions WHERE id=$1', [s.id])).rows[0], s);
        assert.deepEqual((await db.query('SELECT * FROM answers WHERE id=$1', [legacyAnswer.id])).rows[0], legacyAnswer,
            'migration and rerun must preserve the original answer, selection and awarded points');
        assert.deepEqual((await db.query('SELECT * FROM answer_options WHERE answer_id=$1', [legacyAnswer.id])).rows, backfilled,
            'rerunning migration must not duplicate the backfilled selection');
        await assert.rejects(db.query('UPDATE questions SET points=0 WHERE id=$1', [question]), { code: '23514' });
        await assert.rejects(db.query('UPDATE quizzes SET max_attempts=0 WHERE id=$1', [q]), { code: '23514' });
        await assert.rejects(db.query('UPDATE submissions SET score=101 WHERE id=$1', [s.id]), { code: '23514' });
        await db.query('INSERT INTO submissions(quiz_id,student_id,attempt_no) VALUES($1,$2,2)', [q, u]);
        await assert.rejects(db.query('INSERT INTO submissions(quiz_id,student_id,attempt_no) VALUES($1,$2,3)', [q, u]), { code: '23505' });
    }
    finally {
        await db.end();
        await control.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
        await control.end();
    }
});
