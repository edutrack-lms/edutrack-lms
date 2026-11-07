// QA inputs transcribed from docs/analytics-metrics-spec.md (#146 / #42).
// Expected values below are constants, not derived from production analytics code.
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const { setTimeout: delay } = require('node:timers/promises');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../../..');
const quote = value => '"' + value.replaceAll('"', '""') + '"';
const metricNames = ['totalStudents', 'submittedStudentQuizPairs', 'averageScore', 'passRate', 'completionRate', 'totalWatchTime'];
const metrics = values => Object.fromEntries(metricNames.map((name, i) => [name, values[i]]));
const expected = {
    cold: metrics([0, 0, null, null, null, null]),
    progress: metrics([3, 2, 62.5, 50, 0, 1250]),
    benchmark: metrics([4, 7, 70, 71.43, 50, 4750]),
};
const afterExpected = {
    cold: metrics([1, 0, null, null, 0, null]),
    progress: metrics([3, 3, 75, 66.67, 33.33, 1251]),
    benchmark: metrics([4, 8, 68.75, 75, 50, 4751]),
};
const pickMetrics = source => Object.fromEntries(metricNames.map(name => [name, source[name]]));
const snapshotMetrics = items => Object.fromEntries(items.map(row => [row.metric_type, row.metric_value === null ? null : Number(row.metric_value)]));

async function openOfficialEnvironment(connectionString) {
    const target = new URL(connectionString);
    if (!['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) ||
        !/^\/(?:edutrack_lms|edutrack_s6_quan_\d{8}|[a-z0-9_]*(?:test|qa)[a-z0-9_]*)$/.test(target.pathname))
        throw new Error('Official QA requires an explicitly selected loopback test database.');
    const schema = 'official_s6_' + randomBytes(8).toString('hex');
    const options = `-c search_path=${schema},public -c statement_timeout=15000`;
    const owner = new Pool({ connectionString, options });
    const roles = [], pools = [];
    let server;
    const close = async () => {
        if (server) await new Promise(resolve => server.close(resolve));
        await Promise.all(pools.map(pool => pool.end()));
        await owner.query(`DROP SCHEMA IF EXISTS ${quote(schema)} CASCADE`);
        for (const role of roles.reverse()) await owner.query(`DROP ROLE ${quote(role)}`);
        await owner.end();
    };
    try {
        await owner.query(`CREATE SCHEMA ${quote(schema)}`);
        const client = await owner.connect();
        try {
            for (const name of fs.readdirSync(path.join(root, 'migrations')).filter(n => n.endsWith('.sql')).sort())
                await client.query(fs.readFileSync(path.join(root, 'migrations', name), 'utf8'));
        } finally { client.release(); }
        const connections = {};
        for (const kind of ['runtime', 'operator']) {
            const role = schema + '_' + kind, password = randomBytes(24).toString('hex');
            const sql = (await owner.query(`SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L', $1::text,$2::text) AS sql`, [role, password])).rows[0].sql;
            await owner.query(sql); roles.push(role);
            const url = new URL(connectionString); url.username = role; url.password = password;
            connections[kind] = url.toString();
        }
        const business = ['users', 'courses', 'modules', 'lessons', 'video_assets', 'quizzes', 'questions', 'options', 'enrollments', 'submissions', 'answers', 'answer_options', 'lesson_progress'];
        await owner.query(`GRANT SELECT,INSERT,UPDATE,DELETE ON ${business.map(n => `${quote(schema)}.${n}`).join(',')} TO ${quote(roles[0])}`);
        await owner.query(fs.readFileSync(path.join(root, 'scripts/sql/grant-sprint6-access.sql'), 'utf8')
            .split('\n').filter(line => !line.startsWith('\\')).join('\n')
            .replaceAll(':"target_schema"', quote(schema)).replaceAll(':"runtime_role"', quote(roles[0]))
            .replaceAll(':"snapshot_role"', quote(roles[1])));
        const runtime = new Pool({ connectionString: connections.runtime, options });
        const operator = new Pool({ connectionString: connections.operator, options });
        pools.push(runtime, operator);
        const { preflight } = require('../../scripts/lib/analytics-db-preflight');
        const permissions = await preflight(owner, { runtimeRole: roles[0], snapshotRole: roles[1] });
        assert.equal(permissions.status, 'PASS'); assert.equal(permissions.permissionsChecked, true);
        for (const [pool, role] of [[runtime, roles[0]], [operator, roles[1]]])
            assert.equal((await pool.query('SELECT current_user AS name')).rows[0].name, role);
        const { createTokenService } = require('../../services/token.service');
        const tokenService = createTokenService({ accessSecret: randomBytes(32).toString('hex'), refreshSecret: randomBytes(32).toString('hex') });
        const { createApp } = require('../../index');
        server = createApp({ db: runtime, tokenService, progressLogger: { info() {}, warn() {} } }).listen(0, '127.0.0.1');
        await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
        const base = `http://127.0.0.1:${server.address().port}`;
        const users = {}, tokens = {};
        const addUser = async (name, role = 'student') => {
            const user = (await owner.query('INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,\'unused-test-only\',$3) RETURNING id,role', [name, `${name}@official.test`, role])).rows[0];
            users[name] = user; tokens[name] = tokenService.issueTokenPair(user).accessToken;
            return user;
        };
        for (const [name, role] of [['instructor', 'instructor'], ['otherInstructor', 'instructor'], ['admin', 'admin'], ['std_01', 'student'], ['std_02', 'student'], ['std_03', 'student'], ...['A', 'B', 'C', 'D', 'E'].map(n => [n, 'student'])]) await addUser(name, role);
        async function request(method, route, body, actor = 'instructor', status = 200) {
            const response = await fetch(base + '/api/v1' + route, {
                method, headers: { 'content-type': 'application/json', ...(tokens[actor] ? { authorization: `Bearer ${tokens[actor]}` } : {}) },
                ...(body === undefined ? {} : { body: JSON.stringify(body) }),
            });
            const json = response.status === 204 ? null : await response.json();
            assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(json)}`);
            return json;
        }
        const captures = require('../../services/analytics-snapshot.service');
        const capture = (id, day) => captures.captureDailySnapshot(operator, id, day);
        const cliCapture = (id, day) => {
            const result = spawnSync(process.execPath, [path.join(root, 'backend/scripts/capture-analytics.js'), id, day], {
                encoding: 'utf8', env: { ...process.env, DATABASE_URL: connections.operator, DATABASE_TRANSPORT: 'tcp', PGOPTIONS: options },
            });
            assert.equal(result.status, 0, 'Operator CLI must succeed; private stderr is not published.');
            return JSON.parse(result.stdout);
        };
        return { owner, runtime, operator, schema, base, users, tokens, request, capture, cliCapture, close,
            permissions: { status: permissions.status, permissionsChecked: permissions.permissionsChecked, runtime: 'separate LOGIN', operator: 'separate LOGIN + UPDATE(id)' } };
    } catch (error) { await close(); throw error; }
}

async function createOfficialInputs(env) {
    const { owner: db, request, users } = env;
    const cases = {}, attempts = [];
    async function course(key, alias) {
        const id = (await db.query("INSERT INTO courses(instructor_id,title,status) VALUES($1,$2,'published') RETURNING id", [users.instructor.id, `[QA #42] ${alias}`])).rows[0].id;
        const modules = [];
        for (let i = 0; i < 2; i++) modules.push((await db.query('INSERT INTO modules(course_id,title,order_index) VALUES($1,$2,$3) RETURNING id', [id, `Module ${i + 1}`, i])).rows[0].id);
        return (cases[key] = { id, alias, modules, videos: [], quizzes: [], expected: expected[key], afterExpected: afterExpected[key] });
    }
    async function lesson(item, title, type, required = true) {
        return (await db.query('INSERT INTO lessons(module_id,title,type,order_index,required) VALUES($1,$2,$3,$4,$5) RETURNING id', [item.modules[type === 'quiz' ? 1 : 0], title, type, item.videos.length + item.quizzes.length, required])).rows[0].id;
    }
    async function video(item, title, duration, required = true) {
        const id = await lesson(item, title, 'video', required);
        const videoId = (await db.query("INSERT INTO video_assets(lesson_id,storage_url,duration,status) VALUES($1,'https://media.example.test/fixture.mp4',$2,'ready') RETURNING id", [id, duration])).rows[0].id;
        item.videos.push({ id, videoId, duration });
    }
    async function quiz(item, title, weights, type) {
        const id = await lesson(item, title, 'quiz');
        const input = { title, maxAttempts: 10, questions: weights.map((points, i) => ({ text: `Q${i + 1}`, points, type,
            options: [{ text: 'A', isCorrect: true }, ...(type === 'multiple' ? [{ text: 'B', isCorrect: true }] : []), { text: 'C', isCorrect: false }] })) };
        assert.ok(Buffer.byteLength(JSON.stringify(input)) < 32768);
        const created = await request('POST', `/lessons/${id}/quiz`, input, 'instructor', 201);
        await request('POST', `/quizzes/${created.id}/publish`, {});
        item.quizzes.push(created);
    }
    const enroll = (item, name) => request('POST', `/courses/${item.id}/enroll`, {}, name, 201);
    async function submit(item, name, quizIndex, correctCount, expectedScore, passed) {
        const q = item.quizzes[quizIndex];
        const start = await request('POST', `/quizzes/${q.id}/attempts`, {}, name, 201);
        const answers = q.questions.slice(0, correctCount).map(question => ({ questionId: question.id, selectedOptionIds: question.options.filter(o => o.isCorrect).map(o => o.id) }));
        const result = await request('POST', `/submissions/${start.id}/submit`, { answers }, name);
        assert.equal(result.score, expectedScore); assert.equal(result.passed, passed);
        const persisted = (await db.query('SELECT s.score,sum(a.awarded_points)::int AS earned FROM submissions s JOIN answers a ON a.submission_id=s.id WHERE s.id=$1 GROUP BY s.id', [start.id])).rows[0];
        const earned = q.questions.slice(0, correctCount).reduce((n, question) => n + question.points, 0);
        assert.equal(persisted.earned, earned); assert.equal(Number(persisted.score), expectedScore);
        attempts.push({ dataset: item.alias, student: name, quiz: quizIndex + 1, attempt: result.attemptNo, earned, total: q.questions.reduce((n, question) => n + question.points, 0), score: result.score, passed: result.passed });
        return result;
    }
    async function progressAndCounter(item, name, index, position, complete, seconds) {
        const v = item.videos[index];
        await db.query('INSERT INTO lesson_progress(student_id,lesson_id,percent,completed,last_position) VALUES($1,$2,$3,$4,$5)', [users[name].id, v.id, Math.round(position * 10000 / v.duration) / 100, complete, position]);
        // Explicit synthetic counter input. Never present this as native playback evidence.
        await db.query("INSERT INTO watch_sessions(student_id,video_id,started_at,ended_at,max_position,session_watch_seconds,tracking_started_at) VALUES($1,$2,now()-interval '1 day',now(),$3,$4,clock_timestamp()-interval '1 day')", [users[name].id, v.videoId, position, seconds]);
    }
    const cold = await course('cold', 'crs_cold_01');
    await video(cold, 'Cold V1', 600); await video(cold, 'Cold V2', 1200);
    await quiz(cold, 'Cold Q1', Array(20).fill(5), 'single');
    const prog = await course('progress', 'crs_prog_02');
    await video(prog, 'Video A', 600); await video(prog, 'Video B optional', 1200, false);
    await quiz(prog, 'Progress Q1', Array(20).fill(5), 'single');
    for (const name of ['std_01', 'std_02', 'std_03']) await enroll(prog, name);
    await submit(prog, 'std_02', 0, 8, 40, false); await submit(prog, 'std_02', 0, 16, 80, true);
    await submit(prog, 'std_03', 0, 9, 45, false);
    await progressAndCounter(prog, 'std_01', 0, 550, true, 550);
    await progressAndCounter(prog, 'std_02', 1, 600, false, 600);
    await progressAndCounter(prog, 'std_03', 0, 100, false, 100);
    const bench = await course('benchmark', 'crs_bench_03');
    await video(bench, 'Video 1', 600); await video(bench, 'Video 2', 1000);
    await quiz(bench, 'Benchmark Q1', Array(20).fill(5), 'single');
    // 100 valid questions (each <=999 points), total 20000; prefixes =11999/12000/16000/18000.
    await quiz(bench, 'Benchmark Q2', [...Array(59).fill(200), 199, 1, ...Array(38).fill(200), 400], 'multiple');
    for (const name of ['A', 'B', 'C', 'D', 'E']) await enroll(bench, name);
    await submit(bench, 'A', 0, 20, 100, true); await submit(bench, 'A', 1, 100, 100, true);
    await submit(bench, 'B', 0, 14, 70, true); await submit(bench, 'B', 1, 60, 60, false);
    await submit(bench, 'B', 0, 8, 40, false); // latest My Courses=40, best Q1=70.
    await submit(bench, 'C', 0, 0, 0, false);
    await submit(bench, 'D', 0, 16, 80, true); await submit(bench, 'D', 1, 81, 80, true);
    await submit(bench, 'E', 0, 18, 90, true); await submit(bench, 'E', 1, 91, 90, true);
    for (const [name, p1, p2, complete] of [['A', 540, 950, true], ['B', 600, 900, true], ['C', 300, null, false], ['D', 550, 910, true], ['E', 600, 1000, true]]) {
        await progressAndCounter(bench, name, 0, p1, complete, p1);
        if (p2 !== null) await progressAndCounter(bench, name, 1, p2, complete, p2);
    }
    // Input status prescribed by #42; completion KPI reads current required Progress.
    await db.query("UPDATE enrollments SET status=CASE WHEN student_id=$2 THEN 'completed'::enrollment_status WHEN student_id=$3 THEN 'dropped'::enrollment_status ELSE 'active'::enrollment_status END WHERE course_id=$1", [bench.id, users.A.id, users.E.id]);
    const evolve = async key => {
        const item = cases[key];
        if (key === 'cold') await enroll(item, 'std_01');
        else {
            const name = key === 'progress' ? 'std_01' : 'C';
            await submit(item, name, key === 'progress' ? 0 : 1, key === 'progress' ? 20 : 61, key === 'progress' ? 100 : 60, true);
            const before = (await db.query('SELECT * FROM lesson_progress WHERE student_id=$1 ORDER BY lesson_id', [users[name].id])).rows;
            const sessionId = randomUUID(), route = `/lessons/${item.videos[0].id}/watch-sessions`;
            await request('POST', route, { sessionId }, name);
            await delay(1100);
            for (let i = 0; i < 2; i++) await request('PUT', `${route}/${sessionId}`, { sessionWatchSeconds: 1, currentTime: 1, ended: true }, name);
            assert.deepEqual((await db.query('SELECT * FROM lesson_progress WHERE student_id=$1 ORDER BY lesson_id', [users[name].id])).rows, before);
            assert.equal(Number((await db.query('SELECT session_watch_seconds FROM watch_sessions WHERE id=$1', [sessionId])).rows[0].session_watch_seconds), 1);
        }
    };
    return { cases, attempts, evolve };
}

// Independent QA calculation from raw persisted rows. Does not import the
// production aggregation SQL, grading predicate, or expected fixture constants.
async function databaseMetrics(db, courseId) {
    const eligible = (await db.query("SELECT student_id FROM enrollments WHERE course_id=$1 AND status IN ('active','completed')", [courseId])).rows.map(r => r.student_id);
    const lessons = (await db.query('SELECT l.id,l.required FROM lessons l JOIN modules m ON m.id=l.module_id WHERE m.course_id=$1', [courseId])).rows;
    const quizRows = (await db.query('SELECT q.id,sum(question.points)::int AS total FROM quizzes q JOIN lessons l ON l.id=q.lesson_id JOIN modules m ON m.id=l.module_id JOIN questions question ON question.quiz_id=q.id WHERE m.course_id=$1 GROUP BY q.id', [courseId])).rows;
    const submissions = (await db.query("SELECT s.id,s.student_id,s.quiz_id,s.score,COALESCE(sum(a.awarded_points),0)::int AS earned FROM submissions s JOIN quizzes q ON q.id=s.quiz_id JOIN lessons l ON l.id=q.lesson_id JOIN modules m ON m.id=l.module_id LEFT JOIN answers a ON a.submission_id=s.id WHERE m.course_id=$1 AND s.status='submitted' GROUP BY s.id", [courseId])).rows;
    const pairs = new Map();
    for (const row of submissions.filter(s => eligible.includes(s.student_id))) {
        const key = `${row.student_id}/${row.quiz_id}`, prev = pairs.get(key) || { score: 0, passed: false };
        pairs.set(key, { score: Math.max(prev.score, Number(row.score)), passed: prev.passed || row.earned * 100 >= quizRows.find(q => q.id === row.quiz_id).total * 60 });
    }
    const progress = (await db.query('SELECT student_id,lesson_id FROM lesson_progress WHERE completed AND lesson_id=ANY($1::uuid[])', [lessons.filter(l => l.required).map(l => l.id)])).rows;
    const required = lessons.filter(l => l.required);
    const completed = required.length ? eligible.filter(id => required.every(l => progress.some(p => p.student_id === id && p.lesson_id === l.id))).length : 0;
    const counters = (await db.query('SELECT w.student_id,w.session_watch_seconds FROM watch_sessions w JOIN video_assets v ON v.id=w.video_id JOIN lessons l ON l.id=v.lesson_id JOIN modules m ON m.id=l.module_id WHERE m.course_id=$1 AND w.tracking_started_at IS NOT NULL AND w.session_watch_seconds IS NOT NULL', [courseId])).rows.filter(r => eligible.includes(r.student_id));
    const round = value => Math.round(value * 100) / 100, values = [...pairs.values()];
    return metrics([eligible.length, pairs.size, values.length ? round(values.reduce((n, p) => n + p.score, 0) / values.length) : null,
        values.length ? round(values.filter(p => p.passed).length * 100 / values.length) : null,
        eligible.length ? round(completed * 100 / eligible.length) : null,
        counters.length ? round(counters.reduce((n, r) => n + Number(r.session_watch_seconds), 0)) : null]);
}

async function verifyBaseline(env, fixture, key) {
    const item = fixture.cases[key];
    assert.deepEqual(await databaseMetrics(env.owner, item.id), item.expected);
    const api = await env.request('GET', `/courses/${item.id}/analytics`);
    assert.deepEqual(pickMetrics(api), item.expected);
    const students = {
        cold: [],
        progress: [['std_01', 2, 1, 50, false, 0, null, null], ['std_02', 2, 1, 50, false, 1, 80, 100], ['std_03', 2, 0, 0, false, 1, 45, 0]],
        benchmark: [['A', 4, 4, 100, true, 2, 100, 100], ['B', 4, 3, 75, false, 2, 65, 50], ['C', 4, 0, 0, false, 1, 0, 0], ['D', 4, 4, 100, true, 2, 80, 100]],
    };
    assert.equal(api.items.length, students[key].length);
    for (const [name, requiredLessons, completedLessons, percent, completed, pairs, averageScore, passRate] of students[key]) {
        const row = api.items.find(s => s.studentId === env.users[name].id);
        assert.ok(row, `Missing eligible student ${name}`);
        assert.deepEqual(row.courseProgress, { requiredLessons, completedLessons, percent, completed });
        assert.deepEqual([row.submittedStudentQuizPairs, row.averageScore, row.passRate], [pairs, averageScore, passRate]);
    }
    for (const page of [1, 2, 99]) {
        const paged = await env.request('GET', `/courses/${item.id}/analytics?page=${page}&limit=1`);
        assert.deepEqual(pickMetrics(paged), item.expected);
        assert.equal(paged.total, item.expected.totalStudents);
        assert.equal(paged.items.length, page <= item.expected.totalStudents ? 1 : 0);
    }
    const copies = await Promise.all(Array.from({ length: 3 }, () => env.capture(item.id, '2026-11-07')));
    assert.equal(copies.filter(c => c.created).length, 1);
    for (const copy of copies) assert.deepEqual(copy.items, copies[0].items);
    const frozen = copies[0];
    assert.deepEqual(snapshotMetrics(frozen.items), item.expected);
    assert.equal(frozen.period.start, '2026-11-07T00:00:00');
    assert.equal(frozen.period.end, '2026-11-08T00:00:00');
    const labels = (await env.owner.query("SELECT DISTINCT to_char(period_start,'YYYY-MM-DD HH24:MI:SS') AS start,to_char(period_end,'YYYY-MM-DD HH24:MI:SS') AS finish FROM analytics_snapshots WHERE course_id=$1", [item.id])).rows;
    assert.deepEqual(labels, [{ start: '2026-11-07 00:00:00', finish: '2026-11-08 00:00:00' }]);
    const cli = env.cliCapture(item.id, '2026-11-07');
    assert.equal(cli.created, false); assert.deepEqual(cli.items, JSON.parse(JSON.stringify(frozen.items)));
    return { api, frozen, concurrentCreators: 1, cliRetry: true };
}

async function verifyAfterActivity(env, fixture, key, frozen) {
    const item = fixture.cases[key];
    await fixture.evolve(key);
    const api = await env.request('GET', `/courses/${item.id}/analytics`);
    assert.deepEqual(pickMetrics(api), item.afterExpected);
    assert.deepEqual(await databaseMetrics(env.owner, item.id), item.afterExpected);
    const retry = env.cliCapture(item.id, '2026-11-07');
    assert.equal(retry.created, false); assert.deepEqual(retry.items, JSON.parse(JSON.stringify(frozen.items)));
    const next = await env.capture(item.id, '2026-11-08');
    assert.equal(next.created, true); assert.deepEqual(snapshotMetrics(next.items), item.afterExpected);
    assert.equal(next.items.some(row => frozen.items.some(old => old.id === row.id)), false);
    return { api, frozenUnchanged: true, next };
}

module.exports = { openOfficialEnvironment, createOfficialInputs, databaseMetrics, verifyBaseline, verifyAfterActivity,
    metricNames, pickMetrics, snapshotMetrics, expected, afterExpected };
