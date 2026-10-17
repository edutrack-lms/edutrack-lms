const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const { createApp } = require('../index');
const { createTokenService } = require('../services/token.service');
const url = process.env.QUIZ_TEST_DATABASE_URL || (process.env.CI === 'true' ? process.env.DATABASE_URL : null);
test('Sprint 5 real DB/API: upgrade, quiz, security, concurrency, rollback, dashboard', { skip: !url }, async (t) => {
    const schema = 's5_' + randomUUID().replaceAll('-', '');
    const control = new Pool({ connectionString: url });
    const db = new Pool({ connectionString: url, options: `-c search_path=${schema},public` });
    let server;
    try {
        await control.query(`CREATE SCHEMA ${schema}`);
        const migrations = path.join(__dirname, '../../migrations');
        for (const f of readdirSync(migrations).filter(f => f.endsWith('.sql')).sort())
            await db.query(readFileSync(path.join(migrations, f), 'utf8'));
        await db.query(readFileSync(path.join(migrations, '005_quiz_engine.sql'), 'utf8'));
        const tokenService = createTokenService({ accessSecret: randomBytes(32).toString('hex'), refreshSecret: randomBytes(32).toString('hex') });
        const users = {}, tokens = {};
        for (const key of ['instructor', 'otherInstructor', 'student', 'second', 'outsider', 'admin']) {
            const role = key.includes('Instructor') ? 'instructor' : ['instructor', 'admin'].includes(key) ? key : 'student';
            users[key] = (await db.query('INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id,role', [key, key + '@s5.test', 'test-placeholder', role])).rows[0];
            tokens[key] = tokenService.issueTokenPair(users[key]).accessToken;
        }
        const course = (await db.query("INSERT INTO courses(title,instructor_id,status) VALUES('Sprint5',$1,'published') RETURNING id", [users.instructor.id])).rows[0].id;
        const moduleId = (await db.query("INSERT INTO modules(course_id,title,order_index) VALUES($1,'M',0) RETURNING id", [course])).rows[0].id;
        for (const key of ['student', 'second'])
            await db.query('INSERT INTO enrollments(course_id,student_id) VALUES($1,$2)', [course, users[key].id]);
        const lesson = async (type = 'quiz', required = true) => (await db.query("INSERT INTO lessons(module_id,title,type,order_index,required) VALUES($1,'Lesson',$2,0,$3) RETURNING id", [moduleId, type, required])).rows[0].id;
        const lessonId = await lesson();
        server = createApp({ db, tokenService }).listen(0, '127.0.0.1');
        await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
        const req = async (method, route, body, user = 'student') => {
            const r = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${route}`, { method, headers: { 'content-type': 'application/json', ...(user ? { authorization: `Bearer ${tokens[user]}` } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
            const value = r.status === 204 ? null : await r.json();
            if (r.status >= 400)
                assert.ok(value.requestId);
            return { status: r.status, body: value };
        };
        const input = { title: 'Quiz', maxAttempts: 3, questions: [{ text: 'single', type: 'single', points: 1, options: [{ text: 'yes', isCorrect: true }, { text: 'no', isCorrect: false }] }, { text: 'multiple', type: 'multiple', points: 3, options: [{ text: 'a', isCorrect: true }, { text: 'b', isCorrect: true }, { text: 'c', isCorrect: false }] }] };
        let q, attempt, answers;
        await t.test('author validation and permissions; publish and safe learner read', async () => {
            assert.equal((await req('POST', `/lessons/${lessonId}/quiz`, input, 'student')).status, 403);
            assert.equal((await req('POST', `/lessons/${lessonId}/quiz`, input, 'otherInstructor')).status, 403);
            assert.equal((await req('POST', `/lessons/${lessonId}/quiz`, { ...input, maxAttempts: 0 }, 'instructor')).status, 400);
            const created = await req('POST', `/lessons/${lessonId}/quiz`, input, 'instructor');
            assert.equal(created.status, 201);
            q = created.body;
            assert.equal((await req('GET', `/quizzes/${q.id}`)).status, 404);
            assert.equal((await req('POST', `/quizzes/${q.id}/publish`, {}, 'instructor')).status, 200);
            const safe = await req('GET', `/quizzes/${q.id}`);
            assert.equal(safe.status, 200);
            assert.ok(!JSON.stringify(safe.body).includes('isCorrect'));
            assert.equal((await req('GET', `/quizzes/${q.id}`, undefined, null)).status, 401);
            assert.equal((await req('GET', `/quizzes/${q.id}`, undefined, 'outsider')).status, 403);
            answers = { answers: q.questions.map(q => ({ questionId: q.id, selectedOptionIds: q.options.filter(o => o.isCorrect).map(o => o.id) })) };
        });
        await t.test('concurrent start reuses one attempt; locks quiz and parent deletion', async () => {
            const starts = await Promise.all(Array.from({ length: 5 }, () => req('POST', `/quizzes/${q.id}/attempts`, {})));
            assert.equal(starts.filter(s => s.status === 201).length, 1);
            assert.equal(new Set(starts.map(s => s.body.id)).size, 1);
            attempt = starts[0].body.id;
            for (const route of [`/quizzes/${q.id}`, `/courses/lessons/${lessonId}`, `/courses/modules/${moduleId}`, `/courses/${course}`])
                assert.equal((await req('DELETE', route, undefined, 'instructor')).status, 409);
            assert.equal((await req('PUT', `/quizzes/${q.id}`, input, 'instructor')).status, 409);
            assert.equal((await req('PATCH', `/courses/lessons/${lessonId}`, { type: 'video' }, 'instructor')).status, 409);
        });
        await t.test('invalid selections rejected; no cross-student read/submit', async () => {
            const a = answers.answers[0];
            for (const body of [{ answers: [a, a] }, { answers: [{ ...a, selectedOptionIds: [a.selectedOptionIds[0], a.selectedOptionIds[0]] }] }, { answers: [{ ...a, selectedOptionIds: [randomUUID()] }] }, { answers: [{ questionId: randomUUID(), selectedOptionIds: [] }] }])
                assert.equal((await req('POST', `/submissions/${attempt}/submit`, body)).status, 400);
            assert.equal((await req('GET', `/submissions/${attempt}`, undefined, 'second')).status, 403);
            assert.equal((await req('POST', `/submissions/${attempt}/submit`, answers, 'second')).status, 403);
        });
        await t.test('partial multi-choice gets zero; answers hidden before pass; immutable retry', async () => {
            const body = { answers: [answers.answers[0], { ...answers.answers[1], selectedOptionIds: answers.answers[1].selectedOptionIds.slice(0, 1) }] };
            const r = await req('POST', `/submissions/${attempt}/submit`, body);
            assert.equal(r.status, 200);
            assert.equal(r.body.score, 25);
            assert.equal(r.body.answersRevealed, false);
            assert.ok(!JSON.stringify(r.body).includes('isCorrect'));
            assert.ok(!JSON.stringify(r.body).includes('awardedPoints'));
            assert.equal((await req('POST', `/submissions/${attempt}/submit`, body)).body.score, 25);
        });
        await t.test('sequential changed-answer resubmission returns 409 and preserves stored state', async () => {
            const snapshot = async () => ({
                submission: (await db.query('SELECT * FROM submissions WHERE id=$1', [attempt])).rows,
                answers: (await db.query('SELECT * FROM answers WHERE submission_id=$1 ORDER BY id', [attempt])).rows,
                options: (await db.query(`SELECT ao.* FROM answer_options ao JOIN answers a ON a.id=ao.answer_id
                    WHERE a.submission_id=$1 ORDER BY ao.answer_id,ao.option_id`, [attempt])).rows,
                progress: (await db.query('SELECT * FROM lesson_progress WHERE student_id=$1 AND lesson_id=$2', [users.student.id, lessonId])).rows,
                attempts: (await db.query('SELECT count(*)::int AS total FROM submissions WHERE quiz_id=$1 AND student_id=$2', [q.id, users.student.id])).rows[0].total
            });
            const before = await snapshot();
            assert.equal(before.submission[0].status, 'submitted');
            assert.equal(Number(before.submission[0].score), 25);
            const changed = await req('POST', `/submissions/${attempt}/submit`, answers);
            assert.equal(changed.status, 409);
            assert.equal(changed.body.code, 'SUBMISSION_LOCKED');
            assert.deepEqual(await snapshot(), before, 'rejected changes must preserve score, timestamp, answers, completion and attempt count');
        });
        await t.test('concurrent submit yields one result; completion=100 not score; reordered retry', async () => {
            attempt = (await req('POST', `/quizzes/${q.id}/attempts`, {})).body.id;
            const begin = performance.now();
            const results = await Promise.all([req('POST', `/submissions/${attempt}/submit`, answers), req('POST', `/submissions/${attempt}/submit`, answers)]);
            for (const r of results) {
                assert.equal(r.status, 200);
                assert.equal(r.body.score, 100);
                assert.equal(r.body.answersRevealed, true);
            }
            t.diagnostic(`two concurrent local submits: ${Math.round(performance.now() - begin)}ms`);
            const reordered = { answers: [...answers.answers].reverse().map(a => ({ ...a, selectedOptionIds: [...a.selectedOptionIds].reverse() })) };
            assert.equal((await req('POST', `/submissions/${attempt}/submit`, reordered)).status, 200);
            const progress = (await db.query('SELECT percent,completed FROM lesson_progress WHERE student_id=$1 AND lesson_id=$2', [users.student.id, lessonId])).rows[0];
            assert.equal(Number(progress.percent), 100);
            assert.equal(progress.completed, true);
            assert.equal((await db.query('SELECT status FROM enrollments WHERE student_id=$1 AND course_id=$2', [users.student.id, course])).rows[0].status, 'completed');
        });
        await t.test('empty submission scores zero, sticky completion and quota', async () => {
            const id = (await req('POST', `/quizzes/${q.id}/attempts`, {})).body.id;
            const r = await req('POST', `/submissions/${id}/submit`, { answers: [] });
            assert.equal(r.body.score, 0);
            assert.equal((await req('POST', `/quizzes/${q.id}/attempts`, {})).status, 403);
            assert.equal((await db.query('SELECT completed FROM lesson_progress WHERE student_id=$1 AND lesson_id=$2', [users.student.id, lessonId])).rows[0].completed, true);
            assert.equal((await req('GET', `/quizzes/${q.id}/attempts`)).body.total, 3);
        });
        await t.test('transaction rollback if progress write fails; retry succeeds', async () => {
            const id = (await req('POST', `/quizzes/${q.id}/attempts`, {}, 'second')).body.id;
            try {
                await db.query(`CREATE FUNCTION reject_progress() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected failure'; END $$`);
                await db.query('CREATE TRIGGER reject_progress BEFORE INSERT ON lesson_progress FOR EACH ROW EXECUTE FUNCTION reject_progress()');
                assert.equal((await req('POST', `/submissions/${id}/submit`, answers, 'second')).status, 500);
                assert.equal((await db.query('SELECT count(*)::int AS n FROM answers WHERE submission_id=$1', [id])).rows[0].n, 0);
                assert.equal((await db.query('SELECT status FROM submissions WHERE id=$1', [id])).rows[0].status, 'in_progress');
            } finally {
                try {
                    await db.query('DROP TRIGGER IF EXISTS reject_progress ON lesson_progress');
                } finally {
                    await db.query('DROP FUNCTION IF EXISTS reject_progress()');
                }
            }
            assert.equal((await req('POST', `/submissions/${id}/submit`, answers, 'second')).status, 200);
        });
        await t.test('course detail includes quiz completion; dashboards use best score, latest result', async () => {
            const detail = await req('GET', `/courses/${course}`);
            assert.equal(detail.status, 200);
            assert.equal(detail.body.courseProgress.percent, 100);
            assert.equal(detail.body.modules[0].lessons[0].progress.completed, true);
            assert.equal(detail.body.modules[0].lessons[0].quizId, q.id);
            const mine = await req('GET', '/me/courses');
            assert.equal(mine.body.items[0].latestQuizResult.score, 0);
            const stats = await req('GET', `/courses/${course}/analytics`, undefined, 'instructor');
            assert.equal(stats.body.averageScore, 100);
            assert.equal(stats.body.passRate, 100);
            assert.equal(stats.body.submittedStudentQuizPairs, 2);
            assert.equal((await req('GET', `/courses/${course}/analytics`)).status, 403);
            assert.equal((await req('GET', `/courses/${course}/analytics`, undefined, 'otherInstructor')).status, 403);
            assert.equal((await req('GET', '/me/courses?page=x')).status, 400);
        });
        await t.test('author can replace/delete unattempted quiz; empty publish is rejected', async () => {
            const l = await lesson('quiz', false);
            const d = (await req('POST', `/lessons/${l}/quiz`, { ...input, questions: [] }, 'instructor')).body;
            assert.equal((await req('POST', `/quizzes/${d.id}/publish`, {}, 'instructor')).status, 400);
            const updated = await req('PUT', `/quizzes/${d.id}`, input, 'instructor');
            assert.equal(updated.status, 200);
            assert.equal(updated.body.questions.length, 2);
            assert.equal((await req('POST', `/quizzes/${d.id}/publish`, {}, 'admin')).status, 200);
            assert.equal((await req('DELETE', `/quizzes/${d.id}`, undefined, 'instructor')).status, 204);
            assert.equal((await req('DELETE', `/courses/lessons/${l}`, undefined, 'instructor')).status, 204);
        });
        await t.test('60 points passes with percent 100; final failed attempt reveals answers only after submit', async () => {
            const l = await lesson('quiz', false);
            const payload = { ...input, maxAttempts: 1, questions: [{ ...input.questions[0], points: 3 }, { ...input.questions[1], points: 2 }] };
            const d = (await req('POST', `/lessons/${l}/quiz`, payload, 'instructor')).body;
            await req('POST', `/quizzes/${d.id}/publish`, {}, 'instructor');
            const id = (await req('POST', `/quizzes/${d.id}/attempts`, {})).body.id;
            assert.equal((await req('GET', `/submissions/${id}`)).body.answersRevealed, false);
            const single = { answers: [{ questionId: d.questions[0].id, selectedOptionIds: d.questions[0].options.filter(o => o.isCorrect).map(o => o.id) }] };
            const result = await req('POST', `/submissions/${id}/submit`, single);
            assert.equal(result.body.score, 60);
            assert.equal(result.body.passed, true);
            const p = (await db.query('SELECT percent,completed FROM lesson_progress WHERE student_id=$1 AND lesson_id=$2', [users.student.id, l])).rows[0];
            assert.equal(Number(p.percent), 100);
            assert.equal(p.completed, true);
            const other = (await req('POST', `/quizzes/${d.id}/attempts`, {}, 'second')).body.id;
            const result2 = await req('POST', `/submissions/${other}/submit`, { answers: [] }, 'second');
            assert.equal(result2.body.score, 0);
            assert.equal(result2.body.answersRevealed, true);
        });
        await t.test('competing different submissions cannot overwrite winner', async () => {
            const l = await lesson('quiz', false);
            const d = (await req('POST', `/lessons/${l}/quiz`, input, 'instructor')).body;
            await req('POST', `/quizzes/${d.id}/publish`, {}, 'instructor');
            const id = (await req('POST', `/quizzes/${d.id}/attempts`, {})).body.id;
            const full = { answers: d.questions.map(q => ({ questionId: q.id, selectedOptionIds: q.options.filter(o => o.isCorrect).map(o => o.id) })) };
            const rs = await Promise.all([req('POST', `/submissions/${id}/submit`, full), req('POST', `/submissions/${id}/submit`, { answers: [] })]);
            assert.deepEqual(rs.map(r => r.status).sort(), [200, 409]);
            const savedScore = (await db.query('SELECT score FROM submissions WHERE id=$1', [id])).rows[0].score;
            assert.equal(Number(savedScore), rs.find(r => r.status === 200).body.score);
        });
        await t.test('start racing parent deletion never loses an accepted attempt', async () => {
            for (let i = 0; i < 5; i++) {
                const l = await lesson('quiz', false);
                const d = (await req('POST', `/lessons/${l}/quiz`, input, 'instructor')).body;
                await req('POST', `/quizzes/${d.id}/publish`, {}, 'instructor');
                const [start, del] = await Promise.all([req('POST', `/quizzes/${d.id}/attempts`, {}), req('DELETE', `/courses/lessons/${l}`, undefined, 'instructor')]);
                assert.ok((start.status === 201 && del.status === 409) || (start.status === 404 && del.status === 204), JSON.stringify([start, del]));
                if (start.status === 201)
                    assert.equal((await req('GET', `/submissions/${start.body.id}`)).status, 200);
            }
        });
        await t.test('required-only progress 0/25/50/75/100, optional ignored, zero denominator', async () => {
            const { summary } = require('../services/course-summary.service');
            const c = (await db.query("INSERT INTO courses(title,instructor_id,status) VALUES('Progress',$1,'published') RETURNING id", [users.instructor.id])).rows[0].id;
            const m = (await db.query("INSERT INTO modules(course_id,title,order_index) VALUES($1,'P',0) RETURNING id", [c])).rows[0].id;
            assert.equal((await summary(db, c, users.student.id)).percent, 0);
            const ids = [];
            for (let i = 0; i < 5; i++)
                ids.push((await db.query("INSERT INTO lessons(module_id,title,type,required,order_index) VALUES($1,'L',$2,$3,$4) RETURNING id", [m, i % 2 ? 'quiz' : 'video', i < 4, i])).rows[0].id);
            await db.query('INSERT INTO lesson_progress(student_id,lesson_id,percent,completed) VALUES($1,$2,100,true)', [users.student.id, ids[4]]);
            assert.equal((await summary(db, c, users.student.id)).percent, 0);
            for (let i = 0; i < 4; i++) {
                await db.query('INSERT INTO lesson_progress(student_id,lesson_id,percent,completed) VALUES($1,$2,100,true)', [users.student.id, ids[i]]);
                assert.equal((await summary(db, c, users.student.id)).percent, (i + 1) * 25);
            }
        });
    }
    finally {
        if (server)
            await new Promise(resolve => server.close(resolve));
        await db.end();
        await control.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
        await control.end();
    }
});
