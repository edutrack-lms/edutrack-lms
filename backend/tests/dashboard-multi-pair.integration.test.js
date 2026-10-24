const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const { createApp } = require('../index');
const { createTokenService } = require('../services/token.service');

const url = process.env.QUIZ_TEST_DATABASE_URL || (process.env.CI === 'true' ? process.env.DATABASE_URL : null);

// Two student/quiz pairs on one quiz:
// - student A: three attempts 39.96 (fail), 79.92 (pass), 59.94 (fail)
//   latest = 59.94, best = 79.92, pair passed through its best attempt
// - second:    one attempt 39.96 (fail)
//   latest = best = 39.96, pair failed
// Expected: submittedStudentQuizPairs = 2, averageScore = (79.92 + 39.96) / 2 = 59.94, passRate = 1 of 2 = 50
test('dashboard latest vs best with two student-quiz pairs', { skip: !url }, async () => {
    const schema = 'multipair_' + randomUUID().replaceAll('-', '');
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
                [role, role + '@multipair.test', 'test-placeholder', role === 'second' ? 'student' : role])).rows[0];
            tokens[role] = tokenService.issueTokenPair(users[role]).accessToken;
        }
        const courseId = (await db.query("INSERT INTO courses(title,instructor_id,status) VALUES('Multi pair',$1,'published') RETURNING id", [users.instructor.id])).rows[0].id;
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
        // Same weights as the three-attempt rounding test (total 20000).
        const weights = [...Array(12).fill(999), 11, ...Array(8).fill(999), 1, 8];
        const quiz = await request('POST', `/lessons/${lessonId}/quiz`, {
            title: 'Two pairs', maxAttempts: 4,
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
        const submit = (attempt, correct, user = 'student') => request('POST', `/submissions/${attempt.id}/submit`, { answers: answersFor(correct) }, user);

        // Pair 1: student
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
        assert.equal(rC.passed, false);

        // Pair 2: second student, one failing attempt
        const d = await start('second');
        const rD = await submit(d, nines.slice(0, 8), 'second');
        assert.equal(rD.score, 39.96);
        assert.equal(rD.passed, false);

        // Student dashboard: latest attempt, not best
        const mine = await request('GET', '/me/courses', undefined, 'student');
        assert.equal(mine.items[0].latestQuizResult.score, 59.94, 'student dashboard shows the latest attempt, not the best');

        // Second student dashboard: only attempt is both latest and best
        const theirs = await request('GET', '/me/courses', undefined, 'second');
        assert.equal(theirs.items[0].latestQuizResult.score, 39.96);

        // Instructor analytics: one row per student-quiz pair, best score per pair
        const stats = await request('GET', `/courses/${courseId}/analytics`, undefined, 'instructor');
        assert.equal(stats.submittedStudentQuizPairs, 2, 'three attempts by one student plus one by another = two pairs');
        assert.equal(stats.averageScore, 59.94, 'average of best scores per pair: (79.92 + 39.96) / 2');
        assert.equal(stats.passRate, 50, 'one of two pairs passed through its best attempt');
    } finally {
        if (server) await new Promise(resolve => server.close(resolve));
        await db.end();
        await control.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
        await control.end();
    }
});