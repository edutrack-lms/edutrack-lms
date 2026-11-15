// SEC-03 technical isolation fixture; this does not replace independent S7 metric expected data.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createApp } = require('../index');
const { openEnvironment, testUrl } = require('./helpers/sprint7-environment');
const { assertSafeDto } = require('../../scripts/lib/sprint7-probe-validation.cjs');

const endpoints = ['analytics/overview', 'analytics/videos', 'analytics/quizzes', 'risk-students'];
const sorted = values => [...values].sort();

function identifiers(fixture) {
    return [fixture.courseId, fixture.moduleId, fixture.videoLessonId, fixture.quizLessonId,
        fixture.videoId, fixture.quizId, ...fixture.students.map(student => student.id)];
}

function assertCourseBody(endpoint, body, expected, foreign) {
    assertSafeDto(body);
    assert.equal(body.courseId, expected.courseId, 'response course must match the requested course');
    const serialized = JSON.stringify(body);
    for (const id of identifiers(foreign))
        assert.equal(serialized.includes(id), false, 'response must exclude identifiers from the other course');
    if (endpoint === 'analytics/overview') {
        assert.deepEqual(body.modules.map(row => row.moduleId), [expected.moduleId]);
        assert.equal(body.eligibleStudents, expected.students.length);
        assert.equal(body.scoreHistogram.sampleCount, expected.students.length);
    } else if (endpoint === 'analytics/videos') {
        assert.equal(body.total, 1);
        assert.deepEqual(body.items.map(row => [row.videoId, row.lessonId]),
            [[expected.videoId, expected.videoLessonId]]);
        assert.equal(body.items[0].totalWatchTime, expected.watchSeconds * expected.students.length);
    } else if (endpoint === 'analytics/quizzes') {
        assert.equal(body.total, 1);
        assert.deepEqual(body.items.map(row => [row.quizId, row.lessonId]),
            [[expected.quizId, expected.quizLessonId]]);
        assert.equal(body.items[0].eligibleStudents, expected.students.length);
        assert.equal(body.items[0].submittedStudents, expected.students.length);
        assert.equal(body.items[0].averageScore, expected.score);
    } else {
        assert.equal(endpoint, 'risk-students');
        assert.equal(body.summary.activeStudents, expected.students.length);
        assert.equal(body.total, expected.students.length);
        assert.deepEqual(sorted(body.items.map(row => row.studentId)), sorted(expected.students.map(student => student.id)));
        assert.ok(body.items.every(row => row.metrics.averageQuizScore === expected.score));
    }
}

async function seedCourse(environment, label, owner, studentCount, score, watchSeconds) {
    const db = environment.owner;
    const courseId = (await db.query(
        "INSERT INTO courses(instructor_id,title,status) VALUES($1,$2,'published') RETURNING id",
        [owner.id, `SEC03 course ${label}`])).rows[0].id;
    const moduleId = await environment.addModule(courseId);
    const videoLessonId = await environment.addLesson(moduleId, 'video');
    const quizLessonId = await environment.addLesson(moduleId, 'quiz', 1);
    const videoId = (await db.query(
        "INSERT INTO video_assets(lesson_id,storage_url,duration,status) VALUES($1,'https://example.test/sec03',100,'ready') RETURNING id",
        [videoLessonId])).rows[0].id;
    const quizId = await environment.addQuiz(quizLessonId);
    const students = [];
    for (let index = 0; index < studentCount; index++) {
        const student = await environment.addUser(`sec03_${label}_${index}`);
        students.push(student);
        await environment.enroll(courseId, student);
        await environment.submit(quizId, student, 1, score);
        await db.query(
            "INSERT INTO watch_sessions(student_id,video_id,started_at,max_position,session_watch_seconds,tracking_started_at) VALUES($1,$2,'2026-11-09T00:00:00Z',50,$3,'2026-11-09T00:00:00Z')",
            [student.id, videoId, watchSeconds]);
    }
    return { courseId, moduleId, videoLessonId, quizLessonId, videoId, quizId, owner, students, score, watchSeconds };
}

test('SEC-03: four advanced GETs keep course content and cohorts isolated while actors alternate on one HTTP connection',
    { skip: !testUrl, timeout: 60000 }, async t => {
        const environment = await openEnvironment();
        const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
        let server;
        try {
            const a = await seedCourse(environment, 'a', environment.instructor, 2, 20, 11);
            const b = await seedCourse(environment, 'b', environment.other, 3, 80, 37);
            assert.notEqual(a.owner.id, b.owner.id);
            assert.equal(identifiers(a).some(id => identifiers(b).includes(id)), false);
            const sockets = new Set();
            server = http.createServer(createApp({ db: environment.reader, tokenService: environment.tokenService,
                advancedAnalytics: { enabled: true, clock: environment.clock } }));
            server.keepAliveTimeout = 60000;
            server.on('connection', socket => sockets.add(socket));
            await new Promise((resolve, reject) => {
                server.once('error', reject);
                server.listen(0, '127.0.0.1', resolve);
            });
            const request = (endpoint, fixture, actor) => new Promise((resolve, reject) => {
                const token = environment.tokenService.issueTokenPair(actor).accessToken;
                const req = http.get({ host: '127.0.0.1', port: server.address().port, agent,
                    path: `/api/v1/courses/${fixture.courseId}/${endpoint}`,
                    headers: { authorization: `Bearer ${token}` } }, response => {
                    let text = '';
                    response.setEncoding('utf8');
                    response.on('data', chunk => { text += chunk; });
                    response.on('error', reject);
                    response.on('end', () => {
                        try { resolve({ status: response.statusCode, headers: response.headers, body: JSON.parse(text) }); }
                        catch (error) { reject(error); }
                    });
                });
                req.setTimeout(10000, () => req.destroy(new Error('SEC03 local HTTP request timed out')));
                req.on('error', reject);
            });
            const bodies = new Map();
            for (const endpoint of endpoints) {
                await t.test(`${endpoint}: owner/admin switching, foreign denial and exact body membership`, async () => {
                    const sequence = [[a.owner, a, b, 200], [environment.admin, b, a, 200],
                        [b.owner, b, a, 200], [environment.admin, a, b, 200],
                        [a.owner, b, a, 403], [b.owner, a, b, 403],
                        [a.owner, a, b, 200], [b.owner, b, a, 200]];
                    for (const [actor, fixture, foreign, status] of sequence) {
                        const response = await request(endpoint, fixture, actor);
                        assert.equal(response.status, status);
                        assertSafeDto(response.body);
                        if (status === 200) {
                            assert.equal(response.headers['cache-control'], 'no-store');
                            assert.equal(response.body.generatedAt, environment.clock().toISOString());
                            assertCourseBody(endpoint, response.body, fixture, foreign);
                            bodies.set(`${endpoint}:${fixture.courseId}`, response.body);
                        } else {
                            assert.equal(response.body.code, 'FORBIDDEN');
                            for (const id of [...identifiers(a), ...identifiers(b)])
                                assert.equal(JSON.stringify(response.body).includes(id), false);
                        }
                    }
                });
            }
            await t.test('negative controls reject foreign bodies even when the outer courseId is relabelled', () => {
                for (const endpoint of endpoints) {
                    const foreignBody = bodies.get(`${endpoint}:${b.courseId}`);
                    assert.ok(foreignBody, 'successful foreign-course response must exist for the negative control');
                    assert.throws(() => assertCourseBody(endpoint, { ...foreignBody, courseId: a.courseId }, a, b),
                        { name: 'AssertionError' }, 'body checks must catch cross-course content instead of trusting only courseId');
                }
            });
            assert.equal(sockets.size, 1, 'all requests must reuse the same HTTP client connection');
        } finally {
            agent.destroy();
            if (server) await new Promise(resolve => server.close(resolve));
            await environment.close();
        }
    });
