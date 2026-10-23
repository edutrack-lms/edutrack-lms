const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const { createApp } = require('../index');
const { createTokenService } = require('../services/token.service');

const url = process.env.QUIZ_TEST_DATABASE_URL || (process.env.CI === 'true' ? process.env.DATABASE_URL : null);

test('progress edge cases: PG-20 boundaries, dropped enrollment, video not ready, draft course', { skip: !url }, async () => {
    const schema = 'progedge_' + randomUUID().replaceAll('-', '');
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
        for (const role of ['instructor', 'student']) {
            users[role] = (await db.query('INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id,role',
                [role, role + '@progedge.test', 'test-placeholder', role])).rows[0];
            tokens[role] = tokenService.issueTokenPair(users[role]).accessToken;
        }
        server = createApp({ db, tokenService }).listen(0, '127.0.0.1');
        await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });

        const call = async (method, route, body, user = 'student') => {
            const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${route}`, {
                method, headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens[user]}` },
                ...(body === undefined ? {} : { body: JSON.stringify(body) }),
            });
            return { status: response.status, body: await response.json() };
        };
        const newCourse = async status => (await db.query("INSERT INTO courses(title,instructor_id,status) VALUES('Edge',$1,$2) RETURNING id", [users.instructor.id, status])).rows[0].id;
        const newModule = async courseId => (await db.query("INSERT INTO modules(course_id,title,order_index) VALUES($1,'M',0) RETURNING id", [courseId])).rows[0].id;
        const enroll = (courseId, status = 'active') => db.query('INSERT INTO enrollments(student_id,course_id,status) VALUES($1,$2,$3)', [users.student.id, courseId, status]);
        let order = 0;
        const newVideo = async (moduleId, duration, status) => {
            const lessonId = (await db.query("INSERT INTO lessons(module_id,title,type,order_index) VALUES($1,'Video','video',$2) RETURNING id", [moduleId, order++])).rows[0].id;
            await db.query('INSERT INTO video_assets(lesson_id,storage_url,duration,status) VALUES($1,$2,$3,$4)', [lessonId, 'https://cdn.example.test/v.mp4', duration, status]);
            return lessonId;
        };
        const progressRow = async lessonId => (await db.query('SELECT percent, completed, last_position FROM lesson_progress WHERE student_id=$1 AND lesson_id=$2', [users.student.id, lessonId])).rows[0];

        // PG-20: completion starts exactly at 90% of each duration.
        const pgCourse = await newCourse('published');
        const pgModule = await newModule(pgCourse);
        await enroll(pgCourse);
        for (const duration of [100, 1000, 7, 11, 333]) {
            const lessonId = await newVideo(pgModule, duration, 'ready');
            const edge = Math.ceil(0.9 * duration);
            assert.equal((await call('POST', `/lessons/${lessonId}/progress`, { watchedSeconds: edge - 1 })).status, 200);
            assert.equal((await progressRow(lessonId)).completed, false, `duration ${duration}: ${edge - 1}s must not complete`);
            assert.equal((await call('POST', `/lessons/${lessonId}/progress`, { watchedSeconds: edge })).status, 200);
            assert.equal((await progressRow(lessonId)).completed, true, `duration ${duration}: ${edge}s must complete`);
        }

        // Dropped enrollment: progress is rejected and course detail shows no lesson progress.
        const droppedCourse = await newCourse('published');
        const droppedModule = await newModule(droppedCourse);
        const droppedLesson = await newVideo(droppedModule, 100, 'ready');
        await enroll(droppedCourse, 'dropped');
        const denied = await call('POST', `/lessons/${droppedLesson}/progress`, { watchedSeconds: 10 });
        assert.equal(denied.status, 403);
        assert.equal(denied.body.code, 'FORBIDDEN');
        const droppedDetail = await call('GET', `/courses/${droppedCourse}`);
        assert.equal(droppedDetail.status, 200);
        assert.equal(droppedDetail.body.modules[0].lessons[0].progress, null);

        // Video not ready: processing rejects progress; failed keeps saved progress but hides the URL.
        const videoCourse = await newCourse('published');
        const videoModule = await newModule(videoCourse);
        await enroll(videoCourse);
        const processingLesson = await newVideo(videoModule, 100, 'processing');
        const rejected = await call('POST', `/lessons/${processingLesson}/progress`, { watchedSeconds: 5 });
        assert.equal(rejected.status, 400);
        assert.equal(rejected.body.code, 'INVALID_PROGRESS');

        const failedLesson = await newVideo(videoModule, 100, 'ready');
        assert.equal((await call('POST', `/lessons/${failedLesson}/progress`, { watchedSeconds: 50 })).status, 200);
        await db.query("UPDATE video_assets SET status='failed' WHERE lesson_id=$1", [failedLesson]);
        assert.equal(Number((await progressRow(failedLesson)).last_position), 50);
        const videoDetail = await call('GET', `/courses/${videoCourse}`);
        assert.equal(videoDetail.status, 200);
        const failedView = videoDetail.body.modules[0].lessons.find(l => l.id === failedLesson);
        assert.equal(failedView.videoStatus, 'failed');
        assert.equal(failedView.videoAsset, null);
        assert.equal(JSON.stringify(videoDetail.body).includes('cdn.example.test'), false);

        // Draft course: student gets 404, owner gets 200.
        const draft = await newCourse('draft');
        assert.equal((await call('GET', `/courses/${draft}`)).status, 404);
        assert.equal((await call('GET', `/courses/${draft}`, undefined, 'instructor')).status, 200);
    } finally {
        if (server) await new Promise(resolve => server.close(resolve));
        await db.end();
        await control.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
        await control.end();
    }
});