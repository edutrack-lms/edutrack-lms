const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const { spawnSync } = require('node:child_process');
const { createApp } = require('../index');
const { createTokenService } = require('../services/token.service');
const { captureDailySnapshot, dailyPeriod } = require('../services/analytics-snapshot.service');
const { readAnalyticsSource } = require('../services/analytics-source.service');

const url = process.env.QUIZ_TEST_DATABASE_URL || (process.env.CI === 'true' ? process.env.DATABASE_URL : null);
test('daily period validates calendar dates and crosses month/year boundaries', () => {
    assert.equal(dailyPeriod('2026-12-31').end, '2027-01-01T00:00:00');
    assert.equal(dailyPeriod('2028-02-29').end, '2028-03-01T00:00:00');
    for (const day of ['2026-02-29', '2026-04-31', '2026-1-01', 'invalid'])
        assert.throws(() => dailyPeriod(day), { code: 'INVALID_PERIOD' });
});

// New Backend fixtures, not M5's still-pending signed-off ground-truth datasets.
test('Sprint 6 source, Watch Time, frozen snapshots and transactional audit on PostgreSQL', { skip: !url }, async t => {
    const schema = 'analytics_' + randomUUID().replaceAll('-', '');
    const control = new Pool({ connectionString: url });
    const db = new Pool({ connectionString: url, options: `-c search_path=${schema},public` });
    let server;
    try {
        await control.query(`CREATE SCHEMA ${schema}`);
        for (const file of readdirSync(path.join(__dirname, '../../migrations')).filter(f => f.endsWith('.sql')).sort())
            await db.query(readFileSync(path.join(__dirname, '../../migrations', file), 'utf8'));
        await db.query(readFileSync(path.join(__dirname, '../../migrations/006_analytics_foundation.sql'), 'utf8'));
        const tokenService = createTokenService({ accessSecret: randomBytes(32).toString('hex'), refreshSecret: randomBytes(32).toString('hex') });
        const users = {}, tokens = {};
        for (const name of ['instructor', 'admin', 'student', 'second', 'outsider', 'dropped', 'otherInstructor']) {
            const role = name === 'otherInstructor' ? 'instructor' : ['instructor', 'admin'].includes(name) ? name : 'student';
            users[name] = (await db.query('INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,\'test\',$3) RETURNING id,role',
                [name, name + '@analytics.test', role])).rows[0];
            tokens[name] = tokenService.issueTokenPair(users[name]).accessToken;
        }
        const courseId = (await db.query("INSERT INTO courses(title,instructor_id,status) VALUES('Analytics',$1,'published') RETURNING id", [users.instructor.id])).rows[0].id;
        const moduleId = (await db.query("INSERT INTO modules(course_id,title,order_index) VALUES($1,'M',0) RETURNING id", [courseId])).rows[0].id;
        const videoLesson = (await db.query("INSERT INTO lessons(module_id,title,type,order_index) VALUES($1,'V','video',0) RETURNING id", [moduleId])).rows[0].id;
        const videoId = (await db.query("INSERT INTO video_assets(lesson_id,storage_url,duration,status) VALUES($1,'https://example.test/video',120,'ready') RETURNING id", [videoLesson])).rows[0].id;
        const quizIds = [], questionIds = [];
        for (let i = 1; i <= 2; i++) {
            const lesson = (await db.query("INSERT INTO lessons(module_id,title,type,order_index) VALUES($1,$2,'quiz',$3) RETURNING id", [moduleId, `Q${i}`, i])).rows[0].id;
            const quiz = (await db.query("INSERT INTO quizzes(lesson_id,title,max_attempts,status) VALUES($1,'Q',5,'published') RETURNING id", [lesson])).rows[0].id;
            quizIds.push(quiz);
            questionIds.push((await db.query("INSERT INTO questions(quiz_id,text,points,order_index) VALUES($1,'Question',200,0) RETURNING id", [quiz])).rows[0].id);
        }
        await db.query("INSERT INTO lessons(module_id,title,type,order_index,required) VALUES($1,'Optional','video',3,false)", [moduleId]);
        server = createApp({ db, tokenService, progressLogger: { info() {}, warn() {} } }).listen(0, '127.0.0.1');
        await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
        async function request(method, route, body, actor = 'student') {
            const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${route}`, {
                method, headers: { 'content-type': 'application/json', ...(tokens[actor] ? { authorization: `Bearer ${tokens[actor]}` } : {}) },
                ...(body === undefined ? {} : { body: JSON.stringify(body) }),
            });
            return { status: response.status, body: response.status === 204 ? null : await response.json() };
        }
        const stats = async (actor = 'instructor', page = 1) => request('GET', `/courses/${courseId}/analytics?limit=1&page=${page}`, undefined, actor);
        const enroll = (name, status = 'active') => db.query('INSERT INTO enrollments(course_id,student_id,status) VALUES($1,$2,$3)', [courseId, users[name].id, status]);
        const submit = async (name, quizIndex, attempt, score, earned, status = 'submitted') => {
            const id = (await db.query(`INSERT INTO submissions(quiz_id,student_id,attempt_no,score,status,submitted_at)
                VALUES($1,$2,$3,$4,$5,now()) RETURNING id`, [quizIds[quizIndex], users[name].id, attempt, score, status])).rows[0].id;
            if (status === 'submitted') await db.query('INSERT INTO answers(submission_id,question_id,awarded_points) VALUES($1,$2,$3)', [id, questionIds[quizIndex], earned / 100]);
        };
        await t.test('cold start: unknown metrics remain NULL, including persisted snapshot', async () => {
            const result = await stats();
            assert.equal(result.status, 200);
            assert.equal(result.body.totalStudents, 0);
            for (const metric of ['averageScore', 'passRate', 'completionRate', 'totalWatchTime']) assert.equal(result.body[metric], null);
            const captured = await captureDailySnapshot(db, courseId, '2026-10-28');
            assert.equal(captured.items.length, 6);
            assert.equal(captured.items.find(r => r.metric_type === 'averageScore').metric_value, null);
            assert.equal(captured.items.find(r => r.metric_type === 'totalWatchTime').metric_value, null);
        });
        await t.test('in-progress submissions are excluded, zero completion differs from no population', async () => {
            await enroll('student');
            await submit('student', 0, 1, 99, 0, 'in_progress');
            const result = (await stats()).body;
            assert.equal(result.totalStudents, 1);
            assert.equal(result.completionRate, 0);
            assert.equal(result.submittedStudentQuizPairs, 0);
            assert.equal(result.averageScore, null);
            assert.equal(result.passRate, null);
        });
        await t.test('benchmark: best per eligible pair, raw pass threshold and all pages', async () => {
            await db.query("DELETE FROM submissions WHERE status='in_progress'");
            await enroll('second', 'completed'); await enroll('dropped', 'dropped');
            const idle = (await db.query(`INSERT INTO users(name,email,password_hash,role)
                SELECT 'idle'||n,'idle'||n||'@analytics.test','test','student' FROM generate_series(1,101) n RETURNING id`)).rows;
            for (const row of idle) await db.query('INSERT INTO enrollments(course_id,student_id) VALUES($1,$2)', [courseId, row.id]);
            await submit('student', 0, 1, 80, 16000); await submit('student', 0, 2, 20, 4000);
            await submit('student', 1, 1, 20, 4000);
            await submit('second', 0, 1, 60, 11999); // 59.995 rounds to 60, still fails.
            await submit('second', 1, 1, 60, 12000); // Exactly 60 passes.
            await submit('outsider', 0, 1, 100, 20000); await submit('dropped', 0, 1, 100, 20000);
            const result = (await stats()).body;
            assert.equal(result.totalStudents, 103);
            assert.equal(result.items.length, 1);
            assert.equal(result.submittedStudentQuizPairs, 4);
            assert.equal(result.averageScore, 55);
            assert.equal(result.passRate, 50);
            assert.equal((await stats('instructor', 104)).body.averageScore, 55);
            assert.equal((await stats('admin')).status, 200);
            for (const actor of ['student', 'otherInstructor']) assert.equal((await stats(actor)).status, 403);
            assert.equal((await stats('anonymous')).status, 401);
            // enrollment.completed is historical; current required lesson completion is the source.
            assert.equal(result.completionRate, 0);
            await db.query(`INSERT INTO lesson_progress(student_id,lesson_id,percent,completed)
                SELECT $1,l.id,100,true FROM lessons l WHERE l.module_id=$2`, [users.student.id, moduleId]);
            assert.equal((await stats()).body.completionRate, 0.97);
        });
        await t.test('Watch Time: JWT ownership, heartbeat MAX, replay, validation and no progress writes', async () => {
            const sessionId = randomUUID(), route = `/lessons/${videoLesson}/watch-sessions`;
            assert.equal((await request('POST', route, { sessionId }, 'outsider')).status, 403);
            assert.equal((await request('POST', route, { sessionId }, 'instructor')).status, 403);
            assert.equal((await request('POST', route, { sessionId })).status, 200);
            assert.equal((await request('POST', route, { sessionId })).status, 200);
            assert.equal((await request('POST', route, { sessionId }, 'second')).status, 409);
            await db.query("UPDATE watch_sessions SET tracking_started_at=clock_timestamp()-interval '60 seconds' WHERE id=$1", [sessionId]);
            for (const seconds of [10, 20, 30, 20, 30]) {
                const response = await request('PUT', `${route}/${sessionId}`, { sessionWatchSeconds: seconds, currentTime: seconds === 30 ? 100 : 5, studentId: users.outsider.id });
                assert.equal(response.status, 200);
            }
            const back = await request('PUT', `${route}/${sessionId}`, { sessionWatchSeconds: 30, currentTime: 2, ended: true });
            assert.equal(back.body.maxPosition, 100);
            assert.equal(back.body.sessionWatchSeconds, 30);
            for (const body of [{ sessionWatchSeconds: -1, currentTime: 1 }, { sessionWatchSeconds: 999, currentTime: 1 },
                { sessionWatchSeconds: 30, currentTime: 121 }, { sessionWatchSeconds: '30', currentTime: 1 }])
                assert.equal((await request('PUT', `${route}/${sessionId}`, body)).status, 400);
            assert.equal((await request('PUT', `${route}/${sessionId}`, { sessionWatchSeconds: 30, currentTime: 1 }, 'second')).status, 409);
            assert.equal((await stats()).body.totalWatchTime, 30); // Not 10+20+30 and not maxPosition.
            const next = randomUUID();
            await request('POST', route, { sessionId: next });
            await db.query("UPDATE watch_sessions SET tracking_started_at=clock_timestamp()-interval '20 seconds' WHERE id=$1", [next]);
            await request('PUT', `${route}/${next}`, { sessionWatchSeconds: 10, currentTime: 10 });
            assert.equal((await stats()).body.totalWatchTime, 40);
            assert.equal((await db.query('SELECT count(*)::int AS n FROM lesson_progress WHERE student_id=$1', [users.second.id])).rows[0].n, 0);
            await db.query("INSERT INTO watch_sessions(student_id,video_id,started_at,max_position) VALUES($1,$2,now(),120)", [users.student.id, videoId]);
            assert.equal((await stats()).body.totalWatchTime, 40); // Legacy unknown counter is not inferred.
        });
        await t.test('snapshot freezes all six metrics once, concurrent retries keep IDs/values/timestamps', async () => {
            const snapshots = await Promise.all(Array.from({ length: 4 }, () => captureDailySnapshot(db, courseId, '2026-10-29')));
            assert.equal(snapshots.filter(s => s.created).length, 1);
            for (const snapshot of snapshots) assert.deepEqual(snapshot.items, snapshots[0].items);
            assert.equal(Number(snapshots[0].items.find(r => r.metric_type === 'averageScore').metric_value), 55);
            await submit('second', 0, 2, 80, 16000); // New activity, never rewrite locked history.
            const retry = await captureDailySnapshot(db, courseId, '2026-10-29');
            assert.deepEqual(retry.items, snapshots[0].items);
            assert.notEqual((await readAnalyticsSource(db, courseId)).metrics.averageScore, 55);
            const later = await captureDailySnapshot(db, courseId, '2026-10-30');
            assert.equal(later.created, true);
            assert.notDeepEqual(later.items.map(r => r.id), retry.items.map(r => r.id));
            assert.equal((await captureDailySnapshot(db, courseId, '2026-10-28')).items.find(r => r.metric_type === 'averageScore').metric_value, null);
            const cli = spawnSync(process.execPath, [path.join(__dirname, '../scripts/capture-analytics.js'), courseId, '2026-10-29'], {
                env: { ...process.env, DATABASE_URL: url, DATABASE_TRANSPORT: 'tcp', PGOPTIONS: `-c search_path=${schema},public` }, encoding: 'utf8',
            });
            assert.equal(cli.status, 0, cli.stderr);
            assert.equal(JSON.parse(cli.stdout).created, false);
            assert.deepEqual(JSON.parse(cli.stdout).items.map(r => r.id), retry.items.map(r => r.id));
        });
        await t.test('snapshot write failure leaves no partial batch; retry succeeds', async () => {
            await db.query(`CREATE FUNCTION reject_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
                IF NEW.metric_type='passRate' THEN RAISE EXCEPTION 'snapshot failure'; END IF; RETURN NEW; END $$`);
            await db.query('CREATE TRIGGER reject_snapshot BEFORE INSERT ON analytics_snapshots FOR EACH ROW EXECUTE FUNCTION reject_snapshot()');
            await assert.rejects(captureDailySnapshot(db, courseId, '2026-10-31'));
            assert.equal((await db.query("SELECT count(*)::int AS n FROM analytics_snapshots WHERE period_start='2026-10-31'::timestamp")).rows[0].n, 0);
            await db.query('DROP TRIGGER reject_snapshot ON analytics_snapshots');
            assert.equal((await captureDailySnapshot(db, courseId, '2026-10-31')).items.length, 6);
        });
        await t.test('audit only actual successful status transitions; failures roll back course and deletion', async () => {
            const route = `/courses/${courseId}`;
            assert.equal((await request('PATCH', route, { status: 'draft', actorId: users.outsider.id }, 'instructor')).status, 200);
            assert.equal((await request('PATCH', route, { status: 'draft' }, 'instructor')).status, 200);
            assert.equal((await request('PATCH', route, { title: 'Updated' }, 'instructor')).status, 200);
            assert.equal((await request('PATCH', route, { status: 'published' }, 'otherInstructor')).status, 403);
            let logs = (await db.query('SELECT actor_id,action FROM audit_logs ORDER BY created_at')).rows;
            assert.deepEqual(logs, [{ actor_id: users.instructor.id, action: 'course.unpublished' }]);
            await db.query(`CREATE FUNCTION reject_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'audit failure'; END $$`);
            await db.query('CREATE TRIGGER reject_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION reject_audit()');
            assert.equal((await request('PATCH', route, { status: 'published' }, 'instructor')).status, 500);
            assert.equal((await db.query('SELECT status FROM courses WHERE id=$1', [courseId])).rows[0].status, 'draft');
            const empty = (await db.query("INSERT INTO courses(title,instructor_id) VALUES('Empty',$1) RETURNING id", [users.instructor.id])).rows[0].id;
            assert.equal((await request('DELETE', `/courses/${empty}`, undefined, 'instructor')).status, 500);
            assert.equal((await db.query('SELECT count(*)::int AS n FROM courses WHERE id=$1', [empty])).rows[0].n, 1);
            await db.query('DROP TRIGGER reject_audit ON audit_logs');
            assert.equal((await request('DELETE', `/courses/${empty}`, undefined, 'instructor')).status, 204);
            assert.equal((await request('DELETE', `/courses/${empty}`, undefined, 'instructor')).status, 404);
            assert.equal((await request('DELETE', route, undefined, 'instructor')).body.code, 'QUIZ_LOCKED');
            logs = (await db.query('SELECT actor_id,action,resource_id FROM audit_logs ORDER BY created_at')).rows;
            assert.equal(logs.length, 2);
            assert.equal(logs[1].action, 'course.deleted');
            assert.equal(logs[1].resource_id, empty);
            assert.equal(logs[1].actor_id, users.instructor.id);
        });
    } finally {
        if (server) await new Promise(resolve => server.close(resolve));
        await db.end();
        await control.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
        await control.end();
    }
});

test('006 upgrades legacy analytics data without inventing capture times or watch counters', { skip: !url }, async () => {
    const schema = 'analytics_upgrade_' + randomUUID().replaceAll('-', '');
    const control = new Pool({ connectionString: url });
    const db = new Pool({ connectionString: url, options: `-c search_path=${schema},public` });
    try {
        await control.query(`CREATE SCHEMA ${schema}`);
        const directory = path.join(__dirname, '../../migrations');
        for (const file of readdirSync(directory).filter(f => /^00[1-5]_.*\.sql$/.test(f)).sort())
            await db.query(readFileSync(path.join(directory, file), 'utf8'));
        const actor = (await db.query("INSERT INTO users(name,email,password_hash,role) VALUES('I','i@upgrade.test','test','instructor') RETURNING id")).rows[0].id;
        const course = (await db.query("INSERT INTO courses(title,instructor_id) VALUES('C',$1) RETURNING id", [actor])).rows[0].id;
        const snapshot = (await db.query(`INSERT INTO analytics_snapshots(course_id,metric_type,metric_value,period_start,period_end)
            VALUES($1,'legacy',12.34,'2026-10-01','2026-10-02') RETURNING id`, [course])).rows[0].id;
        await db.query('INSERT INTO audit_logs(actor_id,action,resource_type,resource_id) VALUES($1,\'legacy\',\'course\',$2)', [actor, course]);
        const module = (await db.query("INSERT INTO modules(course_id,title,order_index) VALUES($1,'M',0) RETURNING id", [course])).rows[0].id;
        const lesson = (await db.query("INSERT INTO lessons(module_id,title,type,order_index) VALUES($1,'V','video',0) RETURNING id", [module])).rows[0].id;
        const video = (await db.query("INSERT INTO video_assets(lesson_id,storage_url,duration) VALUES($1,'https://example.test/v',120) RETURNING id", [lesson])).rows[0].id;
        const watch = (await db.query("INSERT INTO watch_sessions(student_id,video_id,started_at,max_position) VALUES($1,$2,'2026-10-01 12:00:00',100) RETURNING id", [actor, video])).rows[0].id;
        const migration = readFileSync(path.join(directory, '006_analytics_foundation.sql'), 'utf8');
        await db.query(migration); await db.query(migration);
        const row = (await db.query('SELECT * FROM analytics_snapshots WHERE id=$1', [snapshot])).rows[0];
        assert.equal(Number(row.metric_value), 12.34);
        assert.equal(row.created_at, null);
        const oldWatch = (await db.query("SELECT session_watch_seconds,tracking_started_at,max_position,to_char(started_at,'YYYY-MM-DD HH24:MI:SS') AS started FROM watch_sessions WHERE id=$1", [watch])).rows[0];
        assert.deepEqual(oldWatch, { session_watch_seconds: null, tracking_started_at: null, max_position: 100, started: '2026-10-01 12:00:00' });
        assert.equal((await db.query('SELECT count(*)::int AS n FROM audit_logs')).rows[0].n, 1);
        await assert.rejects(db.query(`INSERT INTO analytics_snapshots(course_id,metric_type,metric_value,period_start,period_end)
            VALUES($1,'legacy',12.34,'2026-10-01','2026-10-02')`, [course]), { code: '23505' });
        await assert.rejects(db.query(`INSERT INTO analytics_snapshots(course_id,metric_type,metric_value,period_start,period_end)
            VALUES($1,'invalid',null,'2026-10-02','2026-10-01')`, [course]), { code: '23514' });
        await db.query(`INSERT INTO analytics_snapshots(course_id,metric_type,metric_value,period_start,period_end)
            VALUES($1,'unknown',null,'2026-10-02','2026-10-03')`, [course]);
        assert.ok((await db.query("SELECT created_at FROM analytics_snapshots WHERE metric_type='unknown'")).rows[0].created_at);
        await assert.rejects(captureDailySnapshot(db, course, '2026-10-01'), { code: 'SNAPSHOT_CONFLICT' });
    } finally {
        await db.end();
        await control.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
        await control.end();
    }
});
