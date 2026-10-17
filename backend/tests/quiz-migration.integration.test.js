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

const migration005 = readFileSync(path.join(__dirname, '../../migrations/005_quiz_engine.sql'), 'utf8');
const checks005 = [
    { table: 'questions', name: 'chk_question_type' },
    { table: 'questions', name: 'chk_question_points' },
    { table: 'quizzes', name: 'chk_quiz_attempts' },
    { table: 'submissions', name: 'chk_submission_score' },
    { table: 'submissions', name: 'chk_submission_attempt_no' }
];

// Pin one connection: failed SQL scripts leave their explicit BEGIN aborted
// until the migration runner rolls back or disconnects that same connection.
async function withLegacyQuiz(action) {
    const schema = 's5_migration_' + randomUUID().replaceAll('-', '');
    const control = new Pool({ connectionString: url });
    let client;
    let created = false;
    try {
        await control.query(`CREATE SCHEMA ${schema}`);
        created = true;
        client = await control.connect();
        await client.query(`SET search_path TO ${schema},public`);
        for (const f of ['001_init_schema.sql', '002_auth_hardening.sql', '003_course_content_fields.sql', '004_video_progress_constraints.sql'])
            await client.query(readFileSync(path.join(__dirname, '../../migrations', f), 'utf8'));
        const instructor = (await client.query("INSERT INTO users(name,email,password_hash,role) VALUES('Instructor','author@migration.test','x','instructor') RETURNING id")).rows[0].id;
        const student = (await client.query("INSERT INTO users(name,email,password_hash,role) VALUES('Student','student@migration.test','x','student') RETURNING id")).rows[0].id;
        const course = (await client.query("INSERT INTO courses(title,instructor_id) VALUES('Legacy course',$1) RETURNING id", [instructor])).rows[0].id;
        const module = (await client.query("INSERT INTO modules(course_id,title,order_index) VALUES($1,'Legacy module',0) RETURNING id", [course])).rows[0].id;
        const lesson = (await client.query("INSERT INTO lessons(module_id,title,type,order_index) VALUES($1,'Legacy lesson','quiz',0) RETURNING id", [module])).rows[0].id;
        const quiz = (await client.query("INSERT INTO quizzes(lesson_id,title,max_attempts) VALUES($1,'Legacy quiz',3) RETURNING id", [lesson])).rows[0].id;
        const question = (await client.query("INSERT INTO questions(quiz_id,text,points,order_index) VALUES($1,'Legacy multiple choice',2,0) RETURNING id", [quiz])).rows[0].id;
        const selected = (await client.query("INSERT INTO options(question_id,text,is_correct) VALUES($1,'Selected correct option',true) RETURNING id", [question])).rows[0].id;
        const unselected = (await client.query("INSERT INTO options(question_id,text,is_correct) VALUES($1,'Unselected correct option',true) RETURNING id", [question])).rows[0].id;
        const submission = (await client.query("INSERT INTO submissions(quiz_id,student_id,attempt_no,status,score,submitted_at) VALUES($1,$2,1,'submitted',50,now()) RETURNING *", [quiz, student])).rows[0];
        const answer = (await client.query('INSERT INTO answers(submission_id,question_id,selected_option_id,awarded_points) VALUES($1,$2,$3,1) RETURNING *', [submission.id, question, selected])).rows[0];
        await action(client, { schema, student, quiz, question, selected, unselected, submission, answer });
    } finally {
        if (client) {
            try { await client.query('ROLLBACK'); } finally { client.release(true); }
        }
        try {
            if (created) await control.query(`DROP SCHEMA ${schema} CASCADE`);
        } finally {
            await control.end();
        }
    }
}

async function checkDefinitions(client, schema) {
    return (await client.query(`SELECT r.relname AS table_name,c.conname,pg_get_constraintdef(c.oid) AS definition
        FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace
        WHERE n.nspname=$1 AND c.conname=ANY($2::text[]) ORDER BY r.relname,c.conname`,
        [schema, checks005.map(c => c.name)])).rows;
}

async function legacySnapshot(client, schema) {
    const data = {};
    for (const table of ['quizzes', 'questions', 'options', 'submissions', 'answers'])
        data[table] = (await client.query(`SELECT * FROM ${table} ORDER BY id`)).rows;
    return {
        data,
        columns: (await client.query(`SELECT table_name,column_name,data_type,column_default,is_nullable
            FROM information_schema.columns WHERE table_schema=$1 ORDER BY table_name,ordinal_position`, [schema])).rows,
        relations: (await client.query(`SELECT r.relname,r.relkind FROM pg_class r JOIN pg_namespace n ON n.oid=r.relnamespace
            WHERE n.nspname=$1 ORDER BY r.relname`, [schema])).rows,
        constraints: (await client.query(`SELECT r.relname,c.conname,pg_get_constraintdef(c.oid) AS definition
            FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace
            WHERE n.nspname=$1 ORDER BY r.relname,c.conname`, [schema])).rows
    };
}

test('005 classifies legacy multiple-choice questions without inventing selections or regrading history', { skip: !url }, async () => {
    await withLegacyQuiz(async (client, fixture) => {
        const before = await legacySnapshot(client, fixture.schema);
        await client.query(migration005);
        assert.equal((await client.query('SELECT type FROM questions WHERE id=$1', [fixture.question])).rows[0].type, 'multiple');
        assert.deepEqual((await client.query('SELECT * FROM answers WHERE id=$1', [fixture.answer.id])).rows[0], fixture.answer);
        assert.deepEqual((await client.query('SELECT * FROM submissions WHERE id=$1', [fixture.submission.id])).rows[0], fixture.submission);
        assert.deepEqual((await client.query('SELECT * FROM answer_options WHERE answer_id=$1', [fixture.answer.id])).rows,
            [{ answer_id: fixture.answer.id, option_id: fixture.selected }], 'only the historically selected option may be backfilled');
        assert.equal((await client.query('SELECT count(*)::int AS n FROM answer_options WHERE option_id=$1', [fixture.unselected])).rows[0].n, 0);
        assert.deepEqual((await client.query('SELECT * FROM options ORDER BY id')).rows, before.data.options);
        const upgraded = await legacySnapshot(client, fixture.schema);
        const mappings = (await client.query('SELECT * FROM answer_options ORDER BY answer_id,option_id')).rows;
        await client.query(migration005);
        assert.deepEqual(await legacySnapshot(client, fixture.schema), upgraded);
        assert.deepEqual((await client.query('SELECT * FROM answer_options ORDER BY answer_id,option_id')).rows, mappings);
    });
});

for (const retained of checks005) {
    test(`005 restores missing checks when only ${retained.name} already exists`, { skip: !url }, async () => {
        await withLegacyQuiz(async (client, fixture) => {
            await client.query(migration005);
            const expected = await checkDefinitions(client, fixture.schema);
            assert.equal(expected.length, checks005.length);
            for (const check of checks005.filter(c => c.name !== retained.name))
                await client.query(`ALTER TABLE ${check.table} DROP CONSTRAINT ${check.name}`);
            const history = (await client.query('SELECT * FROM submissions ORDER BY id')).rows;
            await client.query(migration005);
            assert.deepEqual(await checkDefinitions(client, fixture.schema), expected);
            await client.query(migration005);
            assert.deepEqual(await checkDefinitions(client, fixture.schema), expected);
            assert.deepEqual((await client.query('SELECT * FROM submissions ORDER BY id')).rows, history);
        });
    });
}

test('005 scopes existing constraint names to their target tables', { skip: !url }, async () => {
    await withLegacyQuiz(async (client, fixture) => {
        await client.query('CREATE TABLE unrelated (points integer CONSTRAINT chk_question_points CHECK(points>0))');
        await client.query(migration005);
        const checks = await checkDefinitions(client, fixture.schema);
        for (const check of checks005)
            assert.ok(checks.some(c => c.table_name === check.table && c.conname === check.name), check.name);
        assert.ok(checks.some(c => c.table_name === 'unrelated' && c.conname === 'chk_question_points'));
    });
});

const invalidLegacyCases = [
    {
        name: 'duplicate active attempts', code: '23505', constraint: 'uq_submission_in_progress',
        async poison(client, f) {
            const duplicates = (await client.query('INSERT INTO submissions(quiz_id,student_id,attempt_no) VALUES($1,$2,2),($1,$2,3) RETURNING id', [f.quiz, f.student])).rows;
            return () => client.query('DELETE FROM submissions WHERE id=$1', [duplicates[1].id]);
        }
    },
    {
        name: 'nonpositive question points', code: '23514', constraint: 'chk_question_points',
        async poison(client, f) {
            await client.query('UPDATE questions SET points=0 WHERE id=$1', [f.question]);
            return () => client.query('UPDATE questions SET points=2 WHERE id=$1', [f.question]);
        }
    },
    {
        name: 'nonpositive maxAttempts', code: '23514', constraint: 'chk_quiz_attempts',
        async poison(client, f) {
            await client.query('UPDATE quizzes SET max_attempts=0 WHERE id=$1', [f.quiz]);
            return () => client.query('UPDATE quizzes SET max_attempts=3 WHERE id=$1', [f.quiz]);
        }
    },
    {
        name: 'out-of-range historical score', code: '23514', constraint: 'chk_submission_score',
        async poison(client, f) {
            await client.query('UPDATE submissions SET score=101 WHERE id=$1', [f.submission.id]);
            return () => client.query('UPDATE submissions SET score=50 WHERE id=$1', [f.submission.id]);
        }
    },
    {
        name: 'nonpositive attempt number', code: '23514', constraint: 'chk_submission_attempt_no',
        async poison(client, f) {
            await client.query('UPDATE submissions SET attempt_no=0 WHERE id=$1', [f.submission.id]);
            return () => client.query('UPDATE submissions SET attempt_no=1 WHERE id=$1', [f.submission.id]);
        }
    },
    {
        name: 'invalid type in a partially upgraded schema', code: '23514', constraint: 'chk_question_type',
        async poison(client, f) {
            await client.query("ALTER TABLE questions ADD COLUMN type VARCHAR(16) NOT NULL DEFAULT 'single'");
            await client.query("UPDATE questions SET type='invalid' WHERE id=$1", [f.question]);
            return () => client.query("UPDATE questions SET type='single' WHERE id=$1", [f.question]);
        }
    }
];

for (const invalid of invalidLegacyCases) {
    test(`005 rolls back all DDL/backfill on ${invalid.name}, then succeeds after data repair`, { skip: !url }, async () => {
        await withLegacyQuiz(async (client, fixture) => {
            const repair = await invalid.poison(client, fixture);
            const before = await legacySnapshot(client, fixture.schema);
            await assert.rejects(client.query(migration005), { code: invalid.code, constraint: invalid.constraint });
            await assert.rejects(client.query('SELECT 1'), { code: '25P02' }, 'failed migration must stay aborted until its connection rolls back');
            await client.query('ROLLBACK');
            assert.deepEqual(await legacySnapshot(client, fixture.schema), before,
                'failed migration must not change legacy rows, columns, tables, indexes or constraints');
            assert.equal((await client.query('SELECT to_regclass($1)::text AS name', [`${fixture.schema}.answer_options`])).rows[0].name, null);
            // Explicit test-fixture repair; the migration must never silently repair/delete history.
            await repair();
            await client.query(migration005);
            assert.equal((await checkDefinitions(client, fixture.schema)).length, checks005.length);
            assert.deepEqual((await client.query('SELECT * FROM answer_options WHERE answer_id=$1', [fixture.answer.id])).rows,
                [{ answer_id: fixture.answer.id, option_id: fixture.selected }]);
        });
    });
}
