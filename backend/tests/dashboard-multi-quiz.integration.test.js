const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const { createApp } = require('../index');
const { createTokenService } = require('../services/token.service');

const url = process.env.QUIZ_TEST_DATABASE_URL || (process.env.CI === 'true' ? process.env.DATABASE_URL : null);

// Hai quiz trong cùng một khóa học, 10 học viên đã ghi danh, 3 học viên đã nộp bài.
// Cặp student/quiz đã nộp:
//   s0-Q1: 39.96 (trượt), 79.92 (đạt)  -> best 79.92, đạt
//   s1-Q1: 79.92 (đạt)                 -> best 79.92, đạt
//   s0-Q2: 39.96 (trượt), 0 (trượt)    -> best 39.96, trượt, latest 0
//   s2-Q2: 79.92 (đạt)                 -> best 79.92, đạt
// Kỳ vọng: submittedStudentQuizPairs = 4, passRate = 3/4 = 75,
// averageScore = (79.92 * 3 + 39.96) / 4 = 69.93.
// Mẫu số theo cặp đã nộp, không phải 10 học viên hay 20 cặp đã ghi danh.
test('dashboard analytics counts student-quiz pairs across two quizzes', { skip: !url }, async () => {
    const schema = 'multiquiz_' + randomUUID().replaceAll('-', '');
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
        const roles = ['instructor', ...Array.from({ length: 10 }, (_, i) => `s${i}`)];
        for (const role of roles) {
            const dbRole = role === 'instructor' ? 'instructor' : 'student';
            users[role] = (await db.query('INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id,role',
                [role, role + '@multiquiz.test', 'test-placeholder', dbRole])).rows[0];
            tokens[role] = tokenService.issueTokenPair(users[role]).accessToken;
        }
        const courseId = (await db.query("INSERT INTO courses(title,instructor_id,status) VALUES('Multi quiz',$1,'published') RETURNING id", [users.instructor.id])).rows[0].id;
        const moduleId = (await db.query("INSERT INTO modules(course_id,title,order_index) VALUES($1,'M',0) RETURNING id", [courseId])).rows[0].id;
        const lesson1 = (await db.query("INSERT INTO lessons(module_id,title,type,order_index) VALUES($1,'Quiz 1','quiz',0) RETURNING id", [moduleId])).rows[0].id;
        const lesson2 = (await db.query("INSERT INTO lessons(module_id,title,type,order_index) VALUES($1,'Quiz 2','quiz',1) RETURNING id", [moduleId])).rows[0].id;
        for (let i = 0; i < 10; i++)
            await db.query('INSERT INTO enrollments(course_id,student_id) VALUES($1,$2)', [courseId, users[`s${i}`].id]);
        server = createApp({ db, tokenService }).listen(0, '127.0.0.1');
        await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
        const request = async (method, route, body, user = 's0') => {
            const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${route}`, {
                method, headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens[user]}` },
                ...(body === undefined ? {} : { body: JSON.stringify(body) }),
            });
            const data = await response.json();
            assert.ok(response.ok, `${method} ${route}: ${JSON.stringify(data)}`);
            return data;
        };
        const weights = [...Array(12).fill(999), 11, ...Array(8).fill(999), 1, 8];
        const makeQuiz = async (lessonId, title) => {
            const quiz = await request('POST', `/lessons/${lessonId}/quiz`, {
                title, maxAttempts: 4,
                questions: weights.map((points, i) => ({ text: `Question ${i}`, type: 'single', points,
                    options: [{ text: 'Correct', isCorrect: true }, { text: 'Wrong', isCorrect: false }] })),
            }, 'instructor');
            await request('POST', `/quizzes/${quiz.id}/publish`, {}, 'instructor');
            return quiz;
        };
        const q1 = await makeQuiz(lesson1, 'Quiz 1');
        const q2 = await makeQuiz(lesson2, 'Quiz 2');
        const nines = [...Array(12).keys(), 13, 14, 15, 16, 17, 18, 19, 20];
        const answersFor = (quiz, correct) => quiz.questions.map((question, i) => ({
            questionId: question.id,
            selectedOptionIds: [(correct.includes(i) ? question.options.find(o => o.isCorrect) : question.options.find(o => !o.isCorrect)).id],
        }));
        const attempt = async (quiz, user, correct) => {
            const started = await request('POST', `/quizzes/${quiz.id}/attempts`, {}, user);
            return request('POST', `/submissions/${started.id}/submit`, { answers: answersFor(quiz, correct) }, user);
        };

        // Quiz 1
        let r = await attempt(q1, 's0', nines.slice(0, 8));
        assert.equal(r.score, 39.96); assert.equal(r.passed, false);
        r = await attempt(q1, 's0', nines.slice(0, 16));
        assert.equal(r.score, 79.92); assert.equal(r.passed, true);
        r = await attempt(q1, 's1', nines.slice(0, 16));
        assert.equal(r.score, 79.92); assert.equal(r.passed, true);

        // Quiz 2
        r = await attempt(q2, 's0', nines.slice(0, 8));
        assert.equal(r.score, 39.96); assert.equal(r.passed, false);
        r = await attempt(q2, 's0', []);
        assert.equal(r.score, 0); assert.equal(r.passed, false);
        r = await attempt(q2, 's2', nines.slice(0, 16));
        assert.equal(r.score, 79.92); assert.equal(r.passed, true);

        const stats = await request('GET', `/courses/${courseId}/analytics`, undefined, 'instructor');
        assert.equal(stats.submittedStudentQuizPairs, 4, 'four student-quiz pairs submitted (s0-Q1, s1-Q1, s0-Q2, s2-Q2)');
        assert.equal(stats.passRate, 75, 'three of four pairs passed through their best attempt');
        assert.ok(Math.abs(stats.averageScore - 69.93) < 0.005,
            `averageScore should be the mean of best scores per pair (69.93), got ${stats.averageScore}`);
    } finally {
        if (server) await new Promise(resolve => server.close(resolve));
        await db.end();
        await control.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
        await control.end();
    }
});