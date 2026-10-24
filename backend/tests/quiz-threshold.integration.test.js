const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const { createApp } = require('../index');
const { createTokenService } = require('../services/token.service');

const url = process.env.QUIZ_TEST_DATABASE_URL || (process.env.CI === 'true' ? process.env.DATABASE_URL : null);

test('unrounded quiz pass threshold stays consistent across API reads, retries and analytics', { skip: !url }, async () => {
    const schema = 'threshold_' + randomUUID().replaceAll('-', '');
    const control = new Pool({ connectionString: url });
    const db = new Pool({ connectionString: url, options: `-c search_path=${schema},public` });
    let server;
    try {
        await control.query(`CREATE SCHEMA ${schema}`);
        const migrations = path.join(__dirname, '../../migrations');
        for (const file of readdirSync(migrations).filter(file => file.endsWith('.sql')).sort())
            await db.query(readFileSync(path.join(migrations, file), 'utf8'));
        const tokenService = createTokenService({ accessSecret: randomBytes(32).toString('hex'), refreshSecret: randomBytes(32).toString('hex') });
        const users = {}, tokens = {};
        for (const role of ['instructor', 'student', 'second']) {
            users[role] = (await db.query('INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id,role',
                [role, role + '@threshold.test', 'test-placeholder', role === 'second' ? 'student' : role])).rows[0];
            tokens[role] = tokenService.issueTokenPair(users[role]).accessToken;
        }
        const courseId = (await db.query("INSERT INTO courses(title,instructor_id,status) VALUES('Threshold',$1,'published') RETURNING id", [users.instructor.id])).rows[0].id;
        const moduleId = (await db.query("INSERT INTO modules(course_id,title,order_index) VALUES($1,'M',0) RETURNING id", [courseId])).rows[0].id;
        const lessonId = (await db.query("INSERT INTO lessons(module_id,title,type,order_index) VALUES($1,'Quiz','quiz',0) RETURNING id", [moduleId])).rows[0].id;
        for (const name of ['student', 'second'])
            await db.query('INSERT INTO enrollments(course_id,student_id) VALUES($1,$2)', [courseId, users[name].id]);
        server = createApp({ db, tokenService }).listen(0, '127.0.0.1');
        await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
        const request = async (method, route, body, user = 'student') => {
            const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${route}`, {
                method, headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens[user]}` },
                ...(body === undefined ? {} : { body: JSON.stringify(body) }),
            });
            const data = await response.json();
            assert.ok(response.ok, `${method} ${route}: ${JSON.stringify(data)}`);
            return data;
        };
        // Total 20000, first 13 correct questions earn 11999 (59.995%).
        // One more one-point answer makes exactly 12000 (60%). Both display 60.
        const weights = [...Array(12).fill(999), 11, ...Array(8).fill(999), 1, 8];
        const quiz = await request('POST', `/lessons/${lessonId}/quiz`, {
            title: 'Rounding boundary', maxAttempts: 4,
            questions: weights.map((points, i) => ({ text: `Question ${i}`, type: 'single', points,
                options: [{ text: 'Correct', isCorrect: true }, { text: 'Wrong', isCorrect: false }] })),
        }, 'instructor');
        await request('POST', `/quizzes/${quiz.id}/publish`, {}, 'instructor');
        const answer = question => ({ questionId: question.id, selectedOptionIds: [question.options.find(option => option.isCorrect).id] });
        const below = { answers: quiz.questions.slice(0, 13).map(answer) };
        const start = user => request('POST', `/quizzes/${quiz.id}/attempts`, {}, user);
        const first = await start('student');
        const failed = await request('POST', `/submissions/${first.id}/submit`, below);
        assert.equal(failed.score, 60);
        assert.equal(failed.passed, false, '59.995% must not pass after rounding to 60');
        assert.equal(failed.answersRevealed, false);
        assert.ok(!JSON.stringify(failed).includes('isCorrect'));
        assert.ok(!JSON.stringify(failed).includes('awardedPoints'));
        assert.deepEqual(await request('GET', `/submissions/${first.id}`), failed);
        const retry = await request('POST', `/submissions/${first.id}/submit`, { answers: [...below.answers].reverse() });
        assert.deepEqual(retry, failed, 'retry must preserve score, pass decision and timestamp');
        const detail = await request('GET', `/courses/${courseId}`);
        assert.equal(detail.courseProgress.percent, 0);
        assert.equal(detail.modules[0].lessons[0].progress.completed, false);
        assert.equal((await request('GET', '/me/courses')).items[0].enrollmentStatus, 'active');
        const before = await request('GET', `/courses/${courseId}/analytics`, undefined, 'instructor');
        assert.equal(before.averageScore, 60);
        assert.equal(before.passRate, 0);
        assert.equal(before.items.find(row => row.studentId === users.student.id).passRate, 0);

        const second = await start('student');
        const active = await request('GET', `/submissions/${second.id}`);
        assert.equal(active.passed, null);
        assert.equal(active.answersRevealed, false, 'a rounded prior 60 must not reveal answers during a new attempt');
        const passed = await request('POST', `/submissions/${second.id}/submit`, {
            answers: [...below.answers, answer(quiz.questions[21])],
        });
        assert.equal(passed.score, 60);
        assert.equal(passed.passed, true);
        assert.equal(passed.answersRevealed, true);
        const old = await request('GET', `/submissions/${first.id}`);
        assert.equal(old.passed, false, 'later passing must not reclassify an earlier rounded failure');
        assert.equal(old.answersRevealed, true, 'a genuine later pass unlocks solutions');
        assert.equal(old.score, failed.score);
        assert.equal(old.submittedAt, failed.submittedAt);
        assert.equal((await request('POST', `/submissions/${first.id}/submit`, below)).passed, false);
        assert.equal((await request('GET', '/me/courses')).items[0].enrollmentStatus, 'completed');

                const third = await start('student');
        // Fixture maxAttempts=4; lượt này là lượt thứ 3, còn quota.
        // answersRevealed=true đến từ lần đạt thật trước đó.
        const thirdResult = await request('POST', `/submissions/${third.id}/submit`, { answers: [] });
        assert.equal(thirdResult.passed, false);
        assert.equal(thirdResult.answersRevealed, true, 'after a genuine pass, a later failed attempt with quota left keeps solutions open');
        assert.equal((await request('GET', `/submissions/${third.id}`)).answersRevealed, true, 'reload must keep solutions open');
        assert.equal((await request('GET', `/courses/${courseId}`)).courseProgress.percent, 100, 'completion remains sticky');
        const other = await start('second');
        const otherFailed = await request('POST', `/submissions/${other.id}/submit`, below, 'second');
        assert.equal(otherFailed.passed, false);
        assert.equal(otherFailed.answersRevealed, false, 'another student passing must not reveal solutions');
        const stats = await request('GET', `/courses/${courseId}/analytics`, undefined, 'instructor');
        assert.equal(stats.averageScore, 60);
        assert.equal(stats.submittedStudentQuizPairs, 2);
        assert.equal(stats.passRate, 50, 'only one of two students with displayed score 60 actually passed');
        assert.equal(stats.items.find(row => row.studentId === users.student.id).passRate, 100);
        assert.equal(stats.items.find(row => row.studentId === users.second.id).passRate, 0);
        for (let attemptNo = 2; attemptNo <= 4; attemptNo++) {
            const next = await start('second');
            const last = await request('POST', `/submissions/${next.id}/submit`, below, 'second');
            assert.equal(last.score, 60);
            assert.equal(last.passed, false);
            assert.equal(last.answersRevealed, attemptNo === 4, 'exhaustion can reveal solutions without making the grade a pass');
        }
        assert.equal((await request('GET', `/submissions/${other.id}`, undefined, 'second')).passed, false);
        assert.equal((await request('GET', `/courses/${courseId}`, undefined, 'second')).courseProgress.percent, 0);
        assert.equal((await request('GET', `/courses/${courseId}/analytics`, undefined, 'instructor')).passRate, 50);
    } finally {
        if (server) await new Promise(resolve => server.close(resolve));
        await db.end();
        await control.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
        await control.end();
    }
});
