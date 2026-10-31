const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const { preflight, roleReport } = require('../scripts/lib/analytics-db-preflight');
const { createTechnicalFixture } = require('../scripts/lib/sprint6-db-fixture');
const { submissionPassedSql } = require('../services/quiz-grading.service');
const url = process.env.ANALYTICS_TEST_DATABASE_URL || (process.env.CI === 'true' ? process.env.DATABASE_URL : null);
const root = path.join(__dirname, '../..');
const migration = readFileSync(path.join(root, 'migrations/006_analytics_foundation.sql'), 'utf8');
const tables = ['users', 'courses', 'modules', 'lessons', 'video_assets', 'enrollments', 'quizzes',
    'questions', 'options', 'submissions', 'answers', 'answer_options', 'lesson_progress',
    'watch_sessions', 'analytics_snapshots', 'audit_logs'];
const quote = value => '"' + value.replaceAll('"', '""') + '"';
async function testRoles(client, control, schema, roles) {
    const runtime = schema + '_r', operator = schema + '_o';
    const passwords = new Map();
    for (const role of [runtime, operator]) {
        const password = randomBytes(24).toString('hex');
        passwords.set(role, password);
        const statement = (await control.query(`SELECT format(
            'CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L',
            $1::text,$2::text) AS sql`, [role, password])).rows[0].sql;
        await control.query(statement);
        roles.push(role);
    }
    const permissions = readFileSync(path.join(root, 'scripts/sql/grant-sprint6-access.sql'), 'utf8')
        .split('\n').filter(line => !line.startsWith('\\')).join('\n')
        .replaceAll(':"target_schema"', quote(schema)).replaceAll(':"runtime_role"', quote(runtime))
        .replaceAll(':"snapshot_role"', quote(operator));
    await client.query(permissions);
    // CI requires each LOGIN role's own password, not the administrator password.
    const pool = role => {
        const value = new URL(url);
        value.username = role;
        value.password = passwords.get(role);
        return new Pool({ connectionString: value.toString(), options: `-c search_path=${schema},public` });
    };
    return { runtime, operator, r: pool(runtime), o: pool(operator) };
}
async function withSchema(action) {
    const schema = 's6_db_' + randomUUID().replaceAll('-', '');
    const control = new Pool({ connectionString: url });
    const db = new Pool({ connectionString: url, options: `-c search_path=${schema},public -c timezone=UTC` });
    const client = await db.connect();
    const roles = [];
    try {
        await control.query(`CREATE SCHEMA ${schema}`);
        for (const name of ['001_init_schema.sql', '002_auth_hardening.sql', '003_course_content_fields.sql',
            '004_video_progress_constraints.sql', '005_quiz_engine.sql'])
            await client.query(readFileSync(path.join(root, 'migrations', name), 'utf8'));
        await action({ client, db, control, schema, roles });
    } finally {
        await client.query('ROLLBACK');
        client.release();
        await db.end();
        await control.query(`DROP SCHEMA ${schema} CASCADE`);
        for (const role of roles.reverse()) await control.query(`DROP ROLE ${quote(role)}`);
        await control.end();
    }
}
async function legacy(client) {
    const owner = (await client.query("INSERT INTO users(name,email,password_hash,role) VALUES('Owner','owner@s6.test','preserve-hash','instructor') RETURNING id")).rows[0].id;
    const student = (await client.query("INSERT INTO users(name,email,password_hash,role) VALUES('Student','student@s6.test','preserve-student-hash','student') RETURNING id")).rows[0].id;
    const course = (await client.query("INSERT INTO courses(title,instructor_id,status) VALUES('[S6-DB-AUDIT] Legacy',$1,'published') RETURNING id", [owner])).rows[0].id;
    const module = (await client.query("INSERT INTO modules(course_id,title,order_index) VALUES($1,'M',0) RETURNING id", [course])).rows[0].id;
    const lesson = (await client.query("INSERT INTO lessons(module_id,title,type,order_index) VALUES($1,'Video','video',0) RETURNING id", [module])).rows[0].id;
    const video = (await client.query("INSERT INTO video_assets(lesson_id,storage_url,duration,status) VALUES($1,'https://example.test/s6.mp4',120,'ready') RETURNING id", [lesson])).rows[0].id;
    await client.query('INSERT INTO enrollments(student_id,course_id) VALUES($1,$2)', [student, course]);
    await client.query('INSERT INTO lesson_progress(student_id,lesson_id,percent,completed,last_position) VALUES($1,$2,90,true,30)', [student, lesson]);
    const quizLesson = (await client.query("INSERT INTO lessons(module_id,title,type,order_index) VALUES($1,'Quiz','quiz',1) RETURNING id", [module])).rows[0].id;
    const quiz = (await client.query("INSERT INTO quizzes(lesson_id,title,status) VALUES($1,'Q','published') RETURNING id", [quizLesson])).rows[0].id;
    const question = (await client.query("INSERT INTO questions(quiz_id,text,points,order_index) VALUES($1,'Question',2,0) RETURNING id", [quiz])).rows[0].id;
    const option = (await client.query("INSERT INTO options(question_id,text,is_correct) VALUES($1,'A',true) RETURNING id", [question])).rows[0].id;
    const submission = (await client.query("INSERT INTO submissions(quiz_id,student_id,attempt_no,status,score,submitted_at) VALUES($1,$2,1,'submitted',50,'2026-10-20 12:00:00') RETURNING id", [quiz, student])).rows[0].id;
    const answer = (await client.query('INSERT INTO answers(submission_id,question_id,selected_option_id,awarded_points) VALUES($1,$2,$3,1) RETURNING id', [submission, question, option])).rows[0].id;
    await client.query('INSERT INTO answer_options(answer_id,option_id) VALUES($1,$2)', [answer, option]);
    const snapshot = (await client.query("INSERT INTO analytics_snapshots(course_id,metric_type,metric_value,period_start,period_end) VALUES($1,'legacy',12.34,'2026-10-01','2026-10-02') RETURNING id", [course])).rows[0].id;
    const watch = (await client.query("INSERT INTO watch_sessions(student_id,video_id,started_at,max_position) VALUES($1,$2,'2026-10-01 12:34:56',108) RETURNING id", [student, video])).rows[0].id;
    await client.query("INSERT INTO audit_logs(actor_id,action,resource_type,resource_id) VALUES($1,'legacy','course',$2)", [owner, course]);
    return { owner, student, course, lesson, video, snapshot, watch };
}
async function data(client) {
    const result = {};
    for (const name of tables) result[name] = (await client.query(`SELECT to_jsonb(t) AS row FROM ${name} t ORDER BY to_jsonb(t)::text`)).rows.map(r => r.row);
    return result;
}
async function schemaState(client, schema) {
    return {
        data: await data(client),
        columns: (await client.query(`SELECT table_name,column_name,data_type,udt_name,numeric_precision,numeric_scale,is_nullable,column_default
            FROM information_schema.columns WHERE table_schema=$1 ORDER BY table_name,ordinal_position`, [schema])).rows,
        indexes: (await client.query('SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname=$1 ORDER BY indexname', [schema])).rows,
        constraints: (await client.query(`SELECT r.relname,c.conname,pg_get_constraintdef(c.oid) AS definition
            FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace
            WHERE n.nspname=$1 ORDER BY r.relname,c.conname`, [schema])).rows,
    };
}
test('006 preserves all 16 legacy tables, unknown timestamps/counters, and safe rerun', { skip: !url }, async () => {
    await withSchema(async ({ client, db, schema }) => {
        const fixture = await legacy(client), before = await data(client);
        const beforeSchema = await schemaState(client, schema);
        const report = await preflight(db);
        assert.equal(report.status, 'PASS'); assert.equal(report.environment.read_only, 'on');
        assert.deepEqual(await schemaState(client, schema), beforeSchema, 'preflight must make no schema or data changes');
        await client.query(migration);
        const after = await data(client);
        for (const name of tables) {
            const keys = before[name][0] ? Object.keys(before[name][0]) : [];
            assert.deepEqual(after[name].map(row => Object.fromEntries(keys.map(key => [key, row[key]]))), before[name], name);
        }
        const watch = (await client.query('SELECT session_watch_seconds,tracking_started_at FROM watch_sessions WHERE id=$1', [fixture.watch])).rows[0];
        assert.deepEqual(watch, { session_watch_seconds: null, tracking_started_at: null });
        assert.equal((await client.query('SELECT created_at FROM analytics_snapshots WHERE id=$1', [fixture.snapshot])).rows[0].created_at, null);
        const upgraded = await schemaState(client, schema);
        await client.query(migration);
        assert.deepEqual(await schemaState(client, schema), upgraded);
        assert.equal((await preflight(db)).status, 'PASS');
        await client.query("INSERT INTO analytics_snapshots(course_id,metric_type,metric_value,period_start,period_end) VALUES($1,'totalWatchTime',999999999999999999.99,'2026-10-02','2026-10-03')", [fixture.course]);
        const inserted = (await client.query("INSERT INTO analytics_snapshots(course_id,metric_type,metric_value,period_start,period_end) VALUES($1,'unknown',NULL,'2026-10-02','2026-10-03') RETURNING created_at", [fixture.course])).rows[0];
        assert.ok(inserted.created_at);
        await assert.rejects(client.query('UPDATE watch_sessions SET session_watch_seconds=\'NaN\' WHERE id=$1', [fixture.watch]), { code: '23514' });
        await assert.rejects(client.query('UPDATE watch_sessions SET session_watch_seconds=-1 WHERE id=$1', [fixture.watch]), { code: '23514' });
        await assert.rejects(client.query('UPDATE watch_sessions SET session_watch_seconds=1000000001 WHERE id=$1', [fixture.watch]), { code: '23514' });
    });
});

const invalidCases = [
    ['duplicate snapshot', 'S6_DUPLICATE_SNAPSHOT', (c, f) => c.query('INSERT INTO analytics_snapshots(course_id,metric_type,metric_value,period_start,period_end) SELECT course_id,metric_type,metric_value,period_start,period_end FROM analytics_snapshots WHERE id=$1', [f.snapshot])],
    ['invalid period', 'S6_INVALID_PERIOD', (c, f) => c.query('UPDATE analytics_snapshots SET period_end=period_start WHERE id=$1', [f.snapshot])],
    ['nonfinite metric', 'S6_INVALID_METRIC', (c, f) => c.query("UPDATE analytics_snapshots SET metric_value='NaN' WHERE id=$1", [f.snapshot])],
    ['wrong precision', 'S6_SCHEMA_MISMATCH', c => c.query('ALTER TABLE watch_sessions ADD COLUMN session_watch_seconds NUMERIC(10,1)')],
    ['invented default counter', 'S6_SCHEMA_MISMATCH', c => c.query('ALTER TABLE watch_sessions ADD COLUMN session_watch_seconds NUMERIC(12,2) DEFAULT 0')],
    ['wrong capture time type', 'S6_SCHEMA_MISMATCH', c => c.query('ALTER TABLE analytics_snapshots ADD COLUMN created_at TIMESTAMP')],
    ['same index name on wrong columns', 'S6_SCHEMA_MISMATCH', c => c.query('CREATE UNIQUE INDEX uq_analytics_snapshot_period ON analytics_snapshots(id)')],
    ['same check name, wrong expression', 'S6_SCHEMA_MISMATCH', c => c.query('ALTER TABLE analytics_snapshots ADD CONSTRAINT chk_snapshot_period CHECK(period_end>=period_start)')],
    ['unvalidated check', 'S6_SCHEMA_MISMATCH', c => c.query('ALTER TABLE analytics_snapshots ADD CONSTRAINT chk_snapshot_period CHECK(period_end>period_start) NOT VALID')],
    ['partial tracking with known counter only', 'S6_PARTIAL_TRACKING', async (c, f) => {
        await c.query('ALTER TABLE watch_sessions ADD COLUMN session_watch_seconds NUMERIC(12,2)');
        await c.query('UPDATE watch_sessions SET session_watch_seconds=10 WHERE id=$1', [f.watch]);
    }],
    ['negative old counter', 'S6_INVALID_COUNTER', async c => {
        await c.query('ALTER TABLE watch_sessions ADD COLUMN session_watch_seconds NUMERIC(12,2)');
        await c.query('UPDATE watch_sessions SET session_watch_seconds=-1');
    }],
    ['changed audit retention FK', 'S6_SCHEMA_MISMATCH', c => c.query('ALTER TABLE audit_logs DROP CONSTRAINT audit_logs_actor_id_fkey; ALTER TABLE audit_logs ADD FOREIGN KEY(actor_id) REFERENCES users(id) ON DELETE CASCADE')],
];
for (const [name, code, poison] of invalidCases) test(`006 rejects ${name} without changing history/schema`, { skip: !url }, async () => {
    await withSchema(async ({ client, db, schema }) => {
        const fixture = await legacy(client);
        await poison(client, fixture);
        const before = await schemaState(client, schema);
        await assert.rejects(preflight(db), error => error.message.startsWith(code));
        assert.deepEqual(await schemaState(client, schema), before);
        await assert.rejects(client.query(migration), error => error.message.startsWith(code));
        await assert.rejects(client.query('SELECT 1'), { code: '25P02' });
        await client.query('ROLLBACK');
        assert.deepEqual(await schemaState(client, schema), before);
    });
});

test('006 rolls back preceding DDL on a late failure, then succeeds after repair', { skip: !url }, async () => {
    await withSchema(async ({ client, schema }) => {
        await legacy(client);
        const before = await schemaState(client, schema);
        const faulty = migration.replace('DO $constraints$', "SELECT 1/0;\nDO $constraints$");
        await assert.rejects(client.query(faulty), { code: '22012' });
        await client.query('ROLLBACK');
        assert.deepEqual(await schemaState(client, schema), before);
        await client.query(migration);
    });
});
test('006 handles compatible partial upgrades and ignores check names on another table', { skip: !url }, async () => {
    await withSchema(async ({ client }) => {
        await legacy(client);
        await client.query('ALTER TABLE watch_sessions ADD COLUMN session_watch_seconds NUMERIC(12,2)');
        await client.query('CREATE TABLE unrelated (x integer CONSTRAINT chk_snapshot_period CHECK(x>0))');
        await client.query(migration);
        assert.equal((await client.query("SELECT count(*)::int AS n FROM pg_constraint WHERE conname='chk_snapshot_period' AND conrelid IN ('unrelated'::regclass,'analytics_snapshots'::regclass)")).rows[0].n, 2);
    });
});
test('006 concurrent installers serialize and preserve existing data', { skip: !url }, async () => {
    await withSchema(async ({ client, db }) => {
        await legacy(client);
        await Promise.all([db.query(migration), db.query(migration), db.query(migration)]);
        assert.equal((await client.query('SELECT count(*)::int AS n FROM analytics_snapshots')).rows[0].n, 1);
    });
});
test('reviewed role grants enforce append-only audit/frozen snapshots and course locking', { skip: !url }, async () => {
    await withSchema(async ({ client, control, schema, roles }) => {
        const fixture = await legacy(client);
        await client.query(migration);
        const { runtime, operator, r, o } = await testRoles(client, control, schema, roles);
        assert.equal((await roleReport(client, runtime, 'runtime')).status, 'PASS');
        assert.equal((await roleReport(client, operator, 'snapshot')).status, 'PASS');
        try {
            await r.query("INSERT INTO audit_logs(actor_id,action,resource_type,resource_id) VALUES($1,'course.published','course',$2)", [fixture.owner, fixture.course]);
            for (const sql of ['UPDATE audit_logs SET action=action', 'DELETE FROM audit_logs', 'TRUNCATE audit_logs'])
                await assert.rejects(r.query(sql), { code: '42501' });
            await o.query('SELECT id FROM courses WHERE id=$1 FOR SHARE', [fixture.course]);
            await assert.rejects(o.query("UPDATE courses SET title='not permitted' WHERE id=$1", [fixture.course]), { code: '42501' });
            for (const sql of ['UPDATE analytics_snapshots SET metric_value=0', 'DELETE FROM analytics_snapshots', 'TRUNCATE analytics_snapshots'])
                await assert.rejects(o.query(sql), { code: '42501' });
            await client.query(`REVOKE UPDATE(id) ON courses FROM ${quote(operator)}`);
            await assert.rejects(o.query('SELECT id FROM courses WHERE id=$1 FOR SHARE', [fixture.course]), { code: '42501' });
            assert.equal((await roleReport(client, operator, 'snapshot')).status, 'FAIL');
            const indirect = schema + '_parent';
            await control.query(`CREATE ROLE ${quote(indirect)} NOLOGIN`); roles.push(indirect);
            await client.query(`GRANT UPDATE ON audit_logs TO ${quote(indirect)}`);
            await control.query(`ALTER ROLE ${quote(runtime)} NOINHERIT; GRANT ${quote(indirect)} TO ${quote(runtime)}`);
            assert.equal((await roleReport(client, runtime, 'runtime')).status, 'FAIL',
                'SET ROLE membership must be detected even when NOINHERIT hides the direct grant');
        } finally { await r.end(); await o.end(); }
    });
});

for (const mode of ['direct', 'inherited', 'NOINHERIT', 'nested NOINHERIT', 'PUBLIC'])
    test(`preflight rejects forbidden column/table UPDATE via ${mode}`, { skip: !url }, async () => {
        await withSchema(async ({ client, db, control, schema, roles }) => {
            await legacy(client);
            await client.query(migration);
            const { runtime, operator, r, o } = await testRoles(client, control, schema, roles);
            try {
                await client.query(`GRANT SELECT ON audit_logs TO ${quote(runtime)}`);
                let parent;
                if (!['direct', 'PUBLIC'].includes(mode)) {
                    parent = schema + '_parent';
                    await control.query(`CREATE ROLE ${quote(parent)} NOLOGIN`); roles.push(parent);
                    await client.query(`GRANT USAGE ON SCHEMA ${quote(schema)} TO ${quote(parent)};
                        GRANT SELECT ON audit_logs,analytics_snapshots,courses TO ${quote(parent)}`);
                    let membership = parent;
                    if (mode === 'nested NOINHERIT') {
                        membership = schema + '_middle';
                        await control.query(`CREATE ROLE ${quote(membership)} NOLOGIN NOINHERIT`); roles.push(membership);
                        await control.query(`GRANT ${quote(parent)} TO ${quote(membership)}`);
                    }
                    for (const role of [runtime, operator]) {
                        await control.query(`GRANT ${quote(membership)} TO ${quote(role)}`);
                        if (mode.includes('NOINHERIT')) await control.query(`ALTER ROLE ${quote(role)} NOINHERIT`);
                    }
                }
                for (const [kind, role, connection, table] of [
                    ['runtime', runtime, r, 'audit_logs'],
                    ['snapshot', operator, o, 'analytics_snapshots'],
                    ['snapshot', operator, o, 'courses'],
                ]) {
                    const baseline = await roleReport(client, role, kind);
                    assert.equal(baseline.status, 'PASS', JSON.stringify(baseline));
                    const grantee = mode === 'PUBLIC' ? 'PUBLIC' : quote(parent || role);
                    const columns = (await client.query(`SELECT attname FROM pg_attribute
                        WHERE attrelid=$1::regclass AND attnum>0 AND NOT attisdropped
                        AND ($2::text<>'courses' OR attname<>'id') ORDER BY attnum`, [table, table])).rows;
                    for (const privilege of [...columns.map(row => `UPDATE (${quote(row.attname)})`), 'UPDATE']) {
                        const label = `${mode} ${kind} ${table} ${privilege}`;
                        await client.query(`GRANT ${privilege} ON ${table} TO ${grantee}`);
                        if (privilege !== 'UPDATE') assert.equal((await client.query(
                            "SELECT has_table_privilege($1,$2,'UPDATE') AS allowed", [role, table])).rows[0].allowed, false,
                        'table-level-only checks miss column grants');
                        // Prove the forbidden write is executable, then roll it back.
                        const probe = await connection.connect();
                        try {
                            await probe.query('BEGIN');
                            if (parent) await probe.query(`SET LOCAL ROLE ${quote(parent)}`);
                            const column = privilege === 'UPDATE' ? columns[0].attname : columns.find(row => privilege.includes(quote(row.attname))).attname;
                            const updated = await probe.query(`UPDATE ${table} SET ${quote(column)}=${quote(column)}`);
                            assert.ok(updated.rowCount > 0, label);
                        } finally { await probe.query('ROLLBACK'); probe.release(); }
                        const report = await roleReport(client, role, kind);
                        assert.equal(report.status, 'FAIL', label);
                        if (parent) assert.equal(report.checks.find(row => row.name === 'no_privileged_membership').pass, false, label);
                        const full = await preflight(db, kind === 'runtime' ? { runtimeRole: role } : { snapshotRole: role });
                        assert.equal(full.status, 'FAIL', label);
                        assert.equal(full.environment.read_only, 'on');
                        await client.query(`REVOKE ${privilege} ON ${table} FROM ${grantee}`);
                        if (mode === 'direct' && table === 'courses' && privilege === 'UPDATE') {
                            // Revoking table UPDATE also removes that grantee's
                            // column grants; restore the reviewed id-only baseline.
                            const revoked = await roleReport(client, role, kind);
                            assert.equal(revoked.checks.find(row => row.name === 'courses:locking_update_column').pass, false);
                            await client.query(`GRANT UPDATE(id) ON courses TO ${quote(operator)}`);
                        }
                        assert.equal((await roleReport(client, role, kind)).status, 'PASS', `${label} revoked`);
                    }
                }
            } finally { await r.end(); await o.end(); }
        });
    });

test('Sprint 6 technical fixture creates isolated IDs and preserves later QA activity/passwords on rerun', { skip: !url }, async () => {
    await withSchema(async ({ client, db }) => {
        await client.query(migration);
        const created = await createTechnicalFixture(db, { tag: 'S6-DB-TEST' });
        assert.equal(created.safeReport.status, 'CREATED');
        assert.equal(created.safeReport.cases.length, 3);
        assert.equal(created.credentials.length, 4);
        const serialized = JSON.stringify(created.safeReport);
        assert.ok(created.credentials.every(row => !serialized.includes(row.password)), 'safe report must not expose passwords');
        const cases = created.safeReport.cases;
        const studentA = created.safeReport.accounts.find(row => row.email.startsWith('student.a.')).id;
        const quiz2 = cases[2].lessons.filter(row => row.type === 'quiz')[1];
        const failedQuizProgress = (await client.query(`SELECT percent::float,completed FROM lesson_progress
            WHERE student_id=$1 AND lesson_id=$2`, [studentA, quiz2.id])).rows[0];
        assert.deepEqual(failedQuizProgress, { percent: 0, completed: false },
            'a never-passed quiz contributes 0 progress even when its best score is 50');
        assert.equal((await client.query(`SELECT max(score)::float AS score FROM submissions
            WHERE student_id=$1 AND quiz_id=$2`, [studentA, quiz2.quiz_id])).rows[0].score, 50);
        const quizProgress = (await client.query(`SELECT p.percent::float,p.completed,
            (SELECT bool_or(${submissionPassedSql}) FROM submissions s
             WHERE s.student_id=p.student_id AND s.quiz_id=q.id) AS ever_passed
            FROM lesson_progress p JOIN quizzes q ON q.lesson_id=p.lesson_id
            JOIN lessons l ON l.id=p.lesson_id JOIN modules m ON m.id=l.module_id
            WHERE m.course_id=$1`, [cases[2].courseId])).rows;
        assert.equal(quizProgress.length, 4);
        for (const progress of quizProgress) {
            assert.equal(progress.completed, progress.ever_passed);
            assert.equal(progress.percent, progress.ever_passed ? 100 : 0,
                'quiz progress is sticky completion, not the displayed score');
        }
        assert.equal((await client.query('SELECT count(*)::int AS n FROM enrollments WHERE course_id=$1', [cases[0].courseId])).rows[0].n, 0);
        assert.equal((await client.query(`SELECT sum(w.session_watch_seconds)::float AS seconds FROM watch_sessions w
            JOIN video_assets v ON v.id=w.video_id JOIN lessons l ON l.id=v.lesson_id JOIN modules m ON m.id=l.module_id
            WHERE m.course_id=$1`, [cases[2].courseId])).rows[0].seconds, 40);
        assert.equal((await client.query(`SELECT count(*)::int AS n FROM submissions s JOIN quizzes q ON q.id=s.quiz_id
            JOIN lessons l ON l.id=q.lesson_id JOIN modules m ON m.id=l.module_id WHERE m.course_id=$1`, [cases[2].courseId])).rows[0].n, 5);
        await client.query('UPDATE lesson_progress SET last_position=108,percent=90,completed=true WHERE last_position=107');
        const before = await data(client);
        const reused = await createTechnicalFixture(db, { tag: 'S6-DB-TEST' });
        assert.equal(reused.safeReport.status, 'REUSED');
        assert.equal(reused.credentials.length, 0);
        assert.deepEqual(reused.safeReport.cases.map(row => row.courseId), cases.map(row => row.courseId));
        assert.deepEqual(await data(client), before, 'rerun must not reset progress, attempts, roles, passwords or fixtures');
    });
});
test('Sprint 6 fixture rejects partial existing accounts and leaves existing data untouched', { skip: !url }, async () => {
    await withSchema(async ({ client, db }) => {
        await client.query(migration);
        await client.query("INSERT INTO users(name,email,password_hash,role) VALUES('Existing','owner.s6-partial@example.test','keep','student')");
        const before = await data(client);
        await assert.rejects(createTechnicalFixture(db, { tag: 'S6-PARTIAL' }), { message: 'S6_FIXTURE_CONFLICT' });
        assert.deepEqual(await data(client), before);
        await assert.rejects(createTechnicalFixture(db, { tag: '../bad' }), { message: 'S6_INVALID_FIXTURE_TAG' });
    });
});
