const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openEnvironment, testUrl } = require('./helpers/sprint7-environment');
const { riskStudents } = require('../services/risk-students.service');

test('Sprint 7 risk rules use stored NUMERIC and exact UTC instants on isolated PostgreSQL', { skip: !testUrl }, async t => {
    const e = await openEnvironment();
    const { owner: db, request } = e;
    try {
        const course = await e.addCourse(), module = await e.addModule(course);
        const video = await e.addLesson(module, 'video'), quizLesson = await e.addLesson(module, 'quiz', 1);
        const quiz = await e.addQuiz(quizLesson), quiz2Lesson = await e.addLesson(module, 'quiz', 2), quiz2 = await e.addQuiz(quiz2Lesson);
        await e.addLesson(module, 'video', 3, false);
        const learners = {};
        async function learner(name, { enrolled = '2026-10-01T00:00:00', activity, score, secondScore, status = 'active' } = {}) {
            const user = await e.addUser(name); learners[name] = user;
            await e.enroll(course, user, status, enrolled);
            if (activity) await db.query('INSERT INTO lesson_progress(student_id,lesson_id,updated_at) VALUES($1,$2,$3)', [user.id, video, activity]);
            if (score !== undefined) await e.submit(quiz, user, 1, score);
            if (secondScore !== undefined) await e.submit(quiz2, user, 1, secondScore);
            return user;
        }
        await learner('exact7', { activity: '2026-11-02T12:00:00', score: 40 });
        await learner('older1s', { activity: '2026-11-02T11:59:59', score: 40 });
        await learner('older1micro', { activity: '2026-11-02T11:59:59.999999', score: 40 });
        await learner('grace7', { enrolled: '2026-11-02T12:00:00', activity: '2026-10-01', score: 40 });
        await learner('aggregate49995', { activity: '2026-11-01T12:00:00', score: 49.99, secondScore: 50 });
        await learner('stored50', { activity: '2026-11-01T12:00:00', score: 49.995 });
        await learner('missing');
        await learner('newMissing', { enrolled: '2026-11-09T00:00:00' });
        await learner('future', { activity: '2026-11-10T12:00:00', score: 80 });
        await learner('onlyLow', { activity: '2026-11-09T00:00:00', score: 40 });
        await learner('completed', { status: 'completed', score: null });
        await learner('dropped', { status: 'dropped', score: null });
        const route = `/courses/${course}/risk-students`;
        const byName = body => Object.fromEntries(body.items.map(x => [x.name, x]));
        await t.test('empty cohort returns complete zero summary without NULL aggregates', async () => {
            const empty = await e.addCourse();
            const body = (await request(`/courses/${empty}/risk-students`)).body;
            assert.deepEqual(body.summary, { activeStudents: 0, highRisk: 0, moderateRisk: 0, onTrack: 0 });
            assert.equal(body.total, 0); assert.deepEqual(body.items, []);
        });
        await t.test('strict seven-day boundary, microseconds, grace and future timestamps', async () => {
            const body = (await request(route)).body, rows = byName(body);
            assert.equal(body.generatedAt, '2026-11-09T12:00:00.000Z');
            assert.equal(rows.exact7.riskLevel, 'MODERATE_RISK');
            assert.deepEqual(rows.exact7.reasons, ['AVERAGE_QUIZ_SCORE_BELOW_50']);
            for (const name of ['older1s', 'older1micro']) {
                assert.equal(rows[name].riskLevel, 'HIGH_RISK');
                assert.deepEqual(rows[name].reasons, ['NO_VIDEO_PROGRESS_OVER_7_DAYS', 'AVERAGE_QUIZ_SCORE_BELOW_50']);
            }
            assert.equal(rows.older1micro.metrics.daysInactive, 7); // Display rounding must not decide the flag.
            assert.equal(rows.grace7.riskLevel, 'ON_TRACK'); assert.deepEqual(rows.grace7.reasons, ['NEW_ENROLLMENT_GRACE_PERIOD']);
            assert.equal(rows.future.riskLevel, 'ON_TRACK'); assert.equal(rows.future.metrics.daysInactive, 0);
            assert.equal(rows.onlyLow.riskLevel, 'MODERATE_RISK');
            assert.ok(body.items.every(x => x.enrolledAt.endsWith('Z') && x.metrics.lastActivityAt.endsWith('Z')));
            assert.ok(!JSON.stringify(body).includes('@sprint7.test'));
        });
        await t.test('NUMERIC best average decides risk before rounding; stored precision is not reconstructed', async () => {
            const rows = byName((await request(route)).body);
            assert.equal(rows.aggregate49995.metrics.averageQuizScore, 50);
            assert.equal(rows.aggregate49995.metrics.submittedQuizCount, 2);
            assert.equal(rows.aggregate49995.riskLevel, 'HIGH_RISK');
            assert.equal(rows.stored50.metrics.averageQuizScore, 50); assert.equal(rows.stored50.riskLevel, 'MODERATE_RISK');
            await e.submit(quiz, learners.future, 2, 0); // A lower latest score does not replace best.
            const after = byName((await request(route)).body);
            assert.equal(after.future.metrics.averageQuizScore, 80); assert.equal(after.future.riskLevel, 'ON_TRACK');
        });
        await t.test('no quiz/progress falls back to enrollment, grace hides violations and optional is excluded', async () => {
            const rows = byName((await request(route)).body);
            assert.equal(rows.missing.metrics.averageQuizScore, null); assert.equal(rows.missing.metrics.submittedQuizCount, 0);
            assert.deepEqual(rows.missing.reasons, ['NO_VIDEO_PROGRESS_OVER_7_DAYS', 'NO_QUIZ_SUBMISSION']);
            assert.equal(rows.missing.riskLevel, 'MODERATE_RISK');
            assert.equal(new Date(rows.missing.metrics.lastActivityAt).toISOString(), new Date(rows.missing.enrolledAt).toISOString());
            assert.deepEqual(rows.newMissing.reasons, ['NEW_ENROLLMENT_GRACE_PERIOD', 'NO_QUIZ_SUBMISSION']);
            assert.deepEqual(rows.newMissing.metrics.courseProgress, { requiredLessons: 3, completedLessons: 0, percent: 0, completed: false });
            await db.query('INSERT INTO lesson_progress(student_id,lesson_id,percent,completed,updated_at) VALUES($1,$2,100,true,$3)',
                [learners.missing.id, quizLesson, '2026-11-09T12:00:00']);
            const after = byName((await request(route)).body).missing;
            assert.equal(after.riskLevel, 'MODERATE_RISK'); // Quiz progress does not reset video inactivity.
            assert.equal(after.metrics.courseProgress.percent, 33.33);
        });
        await t.test('active-only cohort, whole-class summary, filtered totals and deterministic pages', async () => {
            const all = (await request(route)).body;
            assert.equal(all.summary.activeStudents, 10); assert.equal(all.total, 10);
            assert.deepEqual(all.summary, { activeStudents: 10, highRisk: 3, moderateRisk: 4, onTrack: 3 });
            assert.ok(all.items.every(x => !['completed', 'dropped'].includes(x.name)));
            const filtered = (await request(route + '?riskLevel=HIGH_RISK&limit=1&page=2')).body;
            assert.deepEqual(filtered.summary, all.summary); assert.equal(filtered.total, 3); assert.equal(filtered.items.length, 1);
            assert.deepEqual(filtered.items[0], all.items[1]);
            assert.deepEqual((await request(route + '?page=999')).body.items, []);
            assert.equal((await request(route + '?page=999')).body.total, 10);
        });
        await t.test('session timezone including DST zones and Node timezone do not change risk', async () => {
            const first = await riskStudents(e.reader, course, e.instructor, { clock: e.clock });
            const originalTZ = process.env.TZ;
            const client = await e.reader.connect();
            const single = { connect: async () => ({ query: (...args) => client.query(...args), release() {} }) };
            try {
                for (const zone of ['UTC', 'Asia/Ho_Chi_Minh', 'America/New_York']) {
                    process.env.TZ = zone;
                    await client.query("SELECT set_config('TimeZone',$1,false)", [zone]);
                    assert.deepEqual(await riskStudents(single, course, e.instructor, { clock: e.clock }), first);
                }
            } finally { if (originalTZ === undefined) delete process.env.TZ; else process.env.TZ = originalTZ; client.release(); }
        });
        await t.test('auth, ownership, strict query validation, flag and source anomaly fail safely', async () => {
            await request(route, null, 401); await request(route, e.student, 403); await request(route, e.other, 403); await request(route, e.admin);
            await request(`/courses/${randomUUID()}/risk-students`, e.instructor, 404);
            for (const query of ['riskLevel=HIGH', 'riskLevel=ALL&riskLevel=ON_TRACK', 'page=0', 'limit=101', 'asOf=2020-01-01', 'riskLevel[x]=ALL'])
                await request(route + '?' + query, e.instructor, 400);
            await e.start(false); await request(route, e.other, 403); await request(route, e.instructor, 503); await e.start();
            await e.submit(quiz, learners.newMissing, 1, null);
            const failure = (await request(route, e.instructor, 500)).body;
            assert.equal(failure.code, 'INTERNAL_ERROR');
            assert.ok(!/SELECT|NULL|submissions|password/.test(JSON.stringify(failure)));
        });
    } finally { await e.close(); }
});
