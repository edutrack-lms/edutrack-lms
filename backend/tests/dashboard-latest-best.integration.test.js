const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const { createApp } = require('../index');
const { createTokenService } = require('../services/token.service');

const url = process.env.QUIZ_TEST_DATABASE_URL || (process.env.CI === 'true' ? process.env.DATABASE_URL : null);

test('dashboard latest and best scores with three attempts', { skip: !url }, async () => {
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
                const nines = [...Array(12).keys(), 13, 14, 15, 16, 17, 18, 19, 20];
        const answersFor = correct => quiz.questions.map((question, i) => ({
            questionId: question.id,
            selectedOptionIds: [(correct.includes(i) ? question.options.find(o => o.isCorrect) : question.options.find(o => !o.isCorrect)).id],
        }));
        const start = user => request('POST', `/quizzes/${quiz.id}/attempts`, {}, user);
        const submit = (attempt, correct) => request('POST', `/submissions/${attempt.id}/submit`, { answers: answersFor(correct) });

        const a = await start('student');
        const rA = await submit(a, nines.slice(0, 8));
        assert.equal(rA.score, 39.96);
        assert.equal(rA.passed, false);

        const b = await start('student');
        const rB = await submit(b, nines.slice(0, 16));
        assert.equal(rB.score, 79.92);
        assert.equal(rB.passed, true);

        const c = await start('student');
        const rC = await submit(c, nines.slice(0, 12));
        assert.equal(rC.score, 59.94);
        assert.equal(rC.passed, false, '59.94 rounds to 60 but must not pass');

        const mine = await request('GET', '/me/courses');
        assert.equal(mine.items[0].latestQuizResult.score, 59.94, 'student dashboard shows the latest attempt');

        const stats = await request('GET', `/courses/${courseId}/analytics`, undefined, 'instructor');
        assert.equal(stats.submittedStudentQuizPairs, 1, 'three attempts count as one student-quiz pair');
        assert.equal(stats.averageScore, 79.92, 'instructor analytics uses the best score');
        assert.equal(stats.passRate, 100, 'the pair passed through its best attempt');
    } finally {
        if (server) await new Promise(resolve => server.close(resolve));
        await db.end();
        await control.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
        await control.end();
    }
});
