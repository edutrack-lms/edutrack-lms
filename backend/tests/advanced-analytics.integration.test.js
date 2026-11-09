const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openEnvironment, testUrl } = require('./helpers/sprint7-environment');

test('Sprint 7 advanced Analytics on isolated PostgreSQL with SELECT-only API role', { skip: !testUrl }, async t => {
    const e = await openEnvironment();
    const { owner: db, request } = e;
    try {
        await t.test('cold start, empty module and no samples preserve counts/arrays/nulls', async () => {
            const course = await e.addCourse(), module = await e.addModule(course);
            const { body, headers } = await request(`/courses/${course}/analytics/overview`);
            assert.equal(headers.get('cache-control'), 'no-store');
            assert.equal(body.generatedAt, e.clock().toISOString());
            assert.equal(body.eligibleStudents, 0); assert.equal(body.modules[0].requiredLessons, 0);
            assert.equal(body.modules[0].completionRate, null);
            assert.equal(body.scoreHistogram.sampleCount, 0);
            assert.deepEqual(body.scoreHistogram.bins.map(x => x.count), [0, 0, 0, 0, 0]);
            const videoLesson = await e.addLesson(module, 'video');
            await db.query("INSERT INTO video_assets(lesson_id,storage_url,duration,status) VALUES($1,'https://example.test/v',100,'ready')", [videoLesson]);
            const quizLesson = await e.addLesson(module, 'quiz', 1); await e.addQuiz(quizLesson);
            const videos = (await request(`/courses/${course}/analytics/videos`)).body.items;
            assert.equal(videos[0].totalWatchTime, null); assert.equal(videos[0].videoCompletionRate, null);
            assert.equal(videos[0].dropOffProxy, null); assert.equal(videos[0].positionBins.length, 10);
            const quizzes = (await request(`/courses/${course}/analytics/quizzes`)).body.items;
            assert.equal(quizzes[0].averageScore, null); assert.equal(quizzes[0].passRate, null);
            assert.equal(quizzes[0].attemptRate, null); assert.equal(quizzes[0].hardestQuestion, null);
            await e.enroll(course, e.student);
            const populated = (await request(`/courses/${course}/analytics/overview`)).body;
            assert.equal(populated.modules[0].completionRate, 0);
            assert.equal((await request(`/courses/${course}/analytics/quizzes`)).body.items[0].attemptRate, 0);
        });
        await t.test('all histogram boundaries, best/latest, cohort and module completion are independent of pages', async () => {
            const course = await e.addCourse(), module = await e.addModule(course), empty = await e.addModule(course, 1);
            const lesson = await e.addLesson(module, 'quiz'), quiz = await e.addQuiz(lesson);
            const video = await e.addLesson(module, 'video', 1); await e.addLesson(module, 'video', 2, false);
            const scores = [0, 19.99, 20, 39.99, 40, 59.99, 60, 79.99, 80, 100];
            for (let i = 0; i < scores.length; i++) {
                const learner = await e.addUser('boundary' + i);
                await e.enroll(course, learner, i === 9 ? 'completed' : 'active');
                await e.submit(quiz, learner, 1, scores[i]);
                if (i === 9) {
                    await e.submit(quiz, learner, 2, 0);
                    await db.query('INSERT INTO lesson_progress(student_id,lesson_id,percent,completed) VALUES($1,$2,100,true),($1,$3,100,true)', [learner.id, lesson, video]);
                }
            }
            const dropped = await e.addUser('dropped'); await e.enroll(course, dropped, 'dropped');
            await e.submit(quiz, dropped, 1, 100); await e.submit(quiz, e.student, 1, 100);
            const body = (await request(`/courses/${course}/analytics/overview`)).body;
            assert.equal(body.eligibleStudents, 10);
            assert.deepEqual(body.scoreHistogram.bins.map(x => x.count), [2, 2, 2, 2, 2]);
            assert.equal(body.scoreHistogram.sampleCount, 10); assert.equal(body.modules[0].completionRate, 10);
            assert.equal(body.modules[0].completedStudents, 1); assert.equal(body.modules[0].requiredLessons, 2);
            assert.equal(body.modules.find(x => x.moduleId === empty).completionRate, null);
            const out = (await request(`/courses/${course}/analytics/quizzes?page=9&limit=1`)).body;
            assert.equal(out.total, 1); assert.deepEqual(out.items, []);
            assert.deepEqual((await request(`/courses/${course}/analytics/overview`)).body, body);
        });
        await t.test('video bins use positive tracked sessions; watch includes zero; seek/open/ties and exact90%', async () => {
            const course = await e.addCourse(), module = await e.addModule(course);
            const videoLesson = await e.addLesson(module, 'video');
            const video = (await db.query("INSERT INTO video_assets(lesson_id,storage_url,duration,status) VALUES($1,'https://example.test/v',20000,'ready') RETURNING id", [videoLesson])).rows[0].id;
            await e.enroll(course, e.student);
            const addSession = (counter, position, tracked = true) => db.query(
                'INSERT INTO watch_sessions(student_id,video_id,started_at,max_position,session_watch_seconds,tracking_started_at) VALUES($1,$2,$3,$4,$5,$6)',
                [e.student.id, video, '2026-11-01', position, counter, tracked ? '2026-11-01T00:00:00Z' : null]);
            const route = `/courses/${course}/analytics/videos`;
            await addSession(0, 0);
            assert.equal((await request(route)).body.items[0].totalWatchTime, 0);
            for (const position of [0, 2000, 17999, 18000, 20000]) await addSession(10, position);
            await addSession(null, 5000, false); await addSession(10, 20001);
            const body = (await request(route)).body, item = body.items[0];
            assert.equal(item.totalWatchTime, 60); assert.equal(item.positionSampleSessions, 5);
            assert.equal(item.excludedPositionSessions, 3); assert.equal(item.completionSessions, 2);
            assert.equal(item.videoCompletionRate, 40); assert.equal(item.positionBins.reduce((n, b) => n + b.count, 0), 5);
            assert.equal(item.positionBins[8].count, 1); assert.equal(item.positionBins[9].count, 2);
            assert.deepEqual(item.dropOffProxy, { method: 'MAX_POSITION_SESSION_PROXY', binKey: '0_10', count: 1, shareOfSample: 20 });
            const dropped = await e.addUser('video_dropped'); await e.enroll(course, dropped, 'dropped');
            await db.query("INSERT INTO watch_sessions(student_id,video_id,started_at,max_position,session_watch_seconds,tracking_started_at) VALUES($1,$2,now(),1,999,now())", [dropped.id, video]);
            assert.deepEqual((await request(route)).body, body);
            await db.query('DELETE FROM watch_sessions WHERE video_id=$1 AND max_position<18000', [video]);
            assert.equal((await request(route)).body.items[0].dropOffProxy, null);
        });
        await t.test('quiz attempts, raw pass59.995 versus60, missing answers, hardest ties and safe DTO', async () => {
            const course = await e.addCourse(), module = await e.addModule(course);
            const quizLesson = await e.addLesson(module, 'quiz'), quiz = await e.addQuiz(quizLesson);
            const second = await e.addUser('quiz_second'), idle = await e.addUser('quiz_idle');
            for (const learner of [e.student, second, idle]) await e.enroll(course, learner);
            const questions = [];
            for (let i = 0; i < 2; i++) questions.push((await db.query(
                "INSERT INTO questions(quiz_id,text,points,order_index) VALUES($1,'private question',100,0) RETURNING id", [quiz])).rows[0].id);
            const a = await e.submit(quiz, e.student, 1, 60), b = await e.submit(quiz, second, 1, 60);
            await db.query('INSERT INTO answers(submission_id,question_id,awarded_points) VALUES($1,$3,100),($1,$4,19.99),($2,$3,100),($2,$4,20)', [a, b, ...questions]);
            await e.submit(quiz, e.student, 2, 20);
            await e.submit(quiz, idle, 1, null, 'in_progress');
            const item = (await request(`/courses/${course}/analytics/quizzes`)).body.items[0];
            assert.equal(item.title, 'Lesson quiz'); assert.equal(item.attemptedStudents, 3);
            assert.equal(item.submittedStudents, 2); assert.equal(item.submittedAttempts, 3);
            assert.equal(item.averageScore, 60); assert.equal(item.passRate, 50); assert.equal(item.attemptRate, 100);
            assert.equal(item.hardestQuestion.questionId, questions[1]); assert.equal(item.hardestQuestion.successRate, 0);
            assert.equal(item.hardestQuestion.submittedAttempts, 3);
            assert.ok(!/is_correct|isCorrect|selectedOption|private question|awarded_points/.test(JSON.stringify(item)));
            await db.query('DELETE FROM answers WHERE submission_id IN ($1,$2)', [a, b]);
            const hardest = (await request(`/courses/${course}/analytics/quizzes`)).body.items[0].hardestQuestion;
            assert.equal(hardest.questionId, [...questions].sort()[0]);
        });
        await t.test('RBAC, validation, disabled flag precedence and existing basic Analytics', async () => {
            const course = await e.addCourse();
            for (const suffix of ['overview', 'videos', 'quizzes']) {
                const route = `/courses/${course}/analytics/${suffix}`;
                await request(route, null, 401); await request(route, e.student, 403); await request(route, e.other, 403);
                await request(route, e.admin);
                await request(`/courses/not-a-uuid/analytics/${suffix}`, e.instructor, 400);
            }
            for (const query of ['page=1&page=2', 'limit=0', 'page[x]=1', 'page=1e2', 'limit=101', 'search=private', 'page=1%27%3BOR%201=1'])
                await request(`/courses/${course}/analytics/videos?${query}`, e.instructor, 400);
            await request(`/courses/${course}/analytics/overview?page=1`, e.instructor, 400);
            await e.start(false);
            await request(`/courses/${course}/analytics/overview`, e.other, 403);
            await request(`/courses/${randomUUID()}/analytics/overview`, e.instructor, 404);
            assert.equal((await request(`/courses/${course}/analytics/overview`, e.instructor, 503)).body.code, 'ADVANCED_ANALYTICS_DISABLED');
            await request(`/courses/${course}/analytics`);
            await e.start();
        });
        await t.test('submitted/NULL fails closed only for score metrics and never writes a repair', async () => {
            const course = await e.addCourse(), module = await e.addModule(course);
            const lesson = await e.addLesson(module, 'quiz'), quiz = await e.addQuiz(lesson);
            await e.enroll(course, e.student); const submission = await e.submit(quiz, e.student, 1, null);
            for (const suffix of ['overview', 'quizzes']) {
                const result = await request(`/courses/${course}/analytics/${suffix}`, e.instructor, 500);
                assert.equal(result.body.code, 'INTERNAL_ERROR');
                assert.deepEqual(Object.keys(result.body).sort(), ['code', 'message', 'requestId']);
            }
            await request(`/courses/${course}/analytics/videos`);
            assert.equal((await db.query('SELECT score FROM submissions WHERE id=$1', [submission])).rows[0].score, null);
            await assert.rejects(() => e.reader.query("UPDATE courses SET title='forbidden' WHERE id=$1", [course]), { code: '42501' });
        });
        await t.test('concurrent enrollment cannot split authorization and aggregate read snapshots', async () => {
            const course = await e.addCourse();
            const { overview } = require('../services/advanced-analytics.service');
            const wrapped = { connect: async () => {
                const client = await e.reader.connect();
                return { release: error => client.release(error), query: async (sql, params) => {
                    const result = await client.query(sql, params);
                    if (sql === 'SELECT instructor_id FROM courses WHERE id=$1') await e.enroll(course, e.student);
                    return result;
                } };
            } };
            const before = await overview(wrapped, course, e.instructor, { clock: e.clock });
            assert.equal(before.eligibleStudents, 0);
            assert.equal((await request(`/courses/${course}/analytics/overview`)).body.eligibleStudents, 1);
        });
        await t.test('read transaction itself rejects writes even when connected as schema owner', async () => {
            const course = await e.addCourse();
            const { readCourse } = require('../services/analytics-read.service');
            let state;
            await assert.rejects(() => readCourse(db, course, e.instructor, async client => {
                try { await client.query("UPDATE courses SET title='should not commit' WHERE id=$1", [course]); }
                catch (error) { state = error.code; throw error; }
            }), { code: 'INTERNAL_ERROR' });
            assert.equal(state, '25006');
            assert.equal((await db.query('SELECT title FROM courses WHERE id=$1', [course])).rows[0].title, 'Technical fixture');
        });
    } finally { await e.close(); }
});
