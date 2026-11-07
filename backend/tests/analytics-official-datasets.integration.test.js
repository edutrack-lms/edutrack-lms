const test = require('node:test');
const assert = require('node:assert/strict');
const { openOfficialEnvironment, createOfficialInputs, verifyBaseline, verifyAfterActivity } = require('./helpers/official-analytics');
const url = process.env.OFFICIAL_TEST_DATABASE_URL || (process.env.GITHUB_ACTIONS === 'true' ? process.env.DATABASE_URL : null);

test('official #42 datasets through restricted API, independent DB calculation and operator snapshots', { skip: !url, timeout: 90000 }, async t => {
    const env = await openOfficialEnvironment(url);
    try {
        const fixture = await createOfficialInputs(env);
        for (const key of ['cold', 'progress', 'benchmark']) await t.test(`${key}: official expected, paging, concurrent/CLI capture, then activity and frozen history`, async () => {
            const baseline = await verifyBaseline(env, fixture, key);
            await verifyAfterActivity(env, fixture, key, baseline.frozen);
        });
        await t.test('raw 59.995 versus 60, best versus latest, sticky completion and dropped exclusion', async () => {
            const bench = fixture.cases.benchmark;
            const b = fixture.attempts.find(a => a.student === 'B' && a.quiz === 2);
            const c = fixture.attempts.find(a => a.student === 'C' && a.quiz === 2);
            assert.deepEqual([b.earned, b.total, b.score, b.passed], [11999, 20000, 60, false]);
            assert.deepEqual([c.earned, c.total, c.score, c.passed], [12000, 20000, 60, true]);
            const stats = await env.request('GET', `/courses/${bench.id}/analytics`);
            const studentB = stats.items.find(row => row.studentId === env.users.B.id);
            assert.equal(studentB.averageScore, 65); assert.equal(studentB.passRate, 50);
            assert.equal(studentB.courseProgress.completedLessons, 3);
            assert.equal(stats.items.some(row => row.studentId === env.users.E.id), false);
            const mine = await env.request('GET', '/me/courses', undefined, 'B');
            assert.equal(mine.items.find(row => row.id === bench.id).latestQuizResult.score, 40);
            const history = await env.request('GET', `/quizzes/${bench.quizzes[0].id}/attempts`, undefined, 'B');
            assert.deepEqual(history.items.map(row => row.score), [40, 70]);
        });
        await t.test('analytics RBAC and snapshot/watch operations create no course audit events', async () => {
            const route = `/courses/${fixture.cases.benchmark.id}/analytics`;
            for (const [actor, status] of [['anonymous', 401], ['B', 403], ['otherInstructor', 403], ['admin', 200]])
                await env.request('GET', route, undefined, actor, status);
            assert.equal((await env.owner.query('SELECT count(*)::int AS n FROM audit_logs')).rows[0].n, 0);
        });
        await t.test('population without required lessons is zero completion; historical completed enrollment is insufficient', async () => {
            const course = (await env.owner.query("INSERT INTO courses(title,instructor_id,status) VALUES('QA no required lessons',$1,'published') RETURNING id", [env.users.instructor.id])).rows[0].id;
            await env.request('POST', `/courses/${course}/enroll`, {}, 'std_01', 201);
            const empty = await env.request('GET', `/courses/${course}/analytics`);
            assert.deepEqual([empty.totalStudents, empty.submittedStudentQuizPairs, empty.averageScore, empty.passRate, empty.completionRate, empty.totalWatchTime], [1, 0, null, null, 0, null]);
            await env.owner.query("UPDATE enrollments SET status='completed' WHERE course_id=$1", [fixture.cases.cold.id]);
            assert.equal((await env.request('GET', `/courses/${fixture.cases.cold.id}/analytics`)).completionRate, 0);
        });
        await t.test('Watch access failures preserve rows; JWT binding, zero and legacy unknown remain distinct', async () => {
            const item = fixture.cases.progress, lesson = item.videos[0], route = `/lessons/${lesson.id}/watch-sessions`;
            const before = (await env.owner.query('SELECT * FROM watch_sessions ORDER BY id')).rows;
            const { randomUUID } = require('node:crypto');
            for (const [actor, status] of [['anonymous', 401], ['instructor', 403], ['E', 403]])
                await env.request('POST', route, { sessionId: randomUUID() }, actor, status);
            await env.owner.query("UPDATE video_assets SET status='processing' WHERE id=$1", [lesson.videoId]);
            assert.equal((await env.request('POST', route, { sessionId: randomUUID() }, 'std_03', 400)).code, 'INVALID_WATCH_SESSION');
            await env.owner.query("UPDATE video_assets SET status='ready' WHERE id=$1", [lesson.videoId]);
            await env.owner.query("UPDATE courses SET status='draft' WHERE id=$1", [item.id]);
            await env.request('POST', route, { sessionId: randomUUID() }, 'std_03', 404);
            await env.owner.query("UPDATE courses SET status='published' WHERE id=$1", [item.id]);
            assert.deepEqual((await env.owner.query('SELECT * FROM watch_sessions ORDER BY id')).rows, before);
            const id = randomUUID();
            await env.request('POST', route, { sessionId: id, studentId: env.users.E.id }, 'std_03');
            const saved = (await env.owner.query('SELECT * FROM watch_sessions WHERE id=$1', [id])).rows[0];
            assert.equal(saved.student_id, env.users.std_03.id); assert.equal(Number(saved.session_watch_seconds), 0);
            for (const [otherRoute, actor] of [[route, 'std_02'], [`/lessons/${item.videos[1].id}/watch-sessions`, 'std_03']])
                await env.request('POST', otherRoute, { sessionId: id }, actor, 409);
            for (const body of [{ sessionWatchSeconds: -1, currentTime: 1 }, { sessionWatchSeconds: 1, currentTime: 601 }, { sessionWatchSeconds: 1e6, currentTime: 1 }])
                await env.request('PUT', `${route}/${id}`, body, 'std_03', 400);
            assert.deepEqual((await env.owner.query('SELECT * FROM watch_sessions WHERE id=$1', [id])).rows[0], saved);
            const legacy = (await env.owner.query('INSERT INTO watch_sessions(student_id,video_id,started_at,max_position) VALUES($1,$2,now(),600) RETURNING id', [env.users.std_03.id, lesson.videoId])).rows[0].id;
            await env.request('POST', route, { sessionId: legacy }, 'std_03', 409);
            assert.equal((await env.owner.query('SELECT session_watch_seconds FROM watch_sessions WHERE id=$1', [legacy])).rows[0].session_watch_seconds, null);
        });
        await t.test('partial snapshot conflict never repairs or overwrites existing rows', async () => {
            const course = fixture.cases.cold.id;
            const first = await env.capture(course, '2026-11-09');
            await env.owner.query('DELETE FROM analytics_snapshots WHERE id=$1', [first.items[0].id]);
            const before = (await env.owner.query("SELECT * FROM analytics_snapshots WHERE course_id=$1 AND period_start='2026-11-09' ORDER BY id", [course])).rows;
            await assert.rejects(env.capture(course, '2026-11-09'), { code: 'SNAPSHOT_CONFLICT' });
            assert.deepEqual((await env.owner.query("SELECT * FROM analytics_snapshots WHERE course_id=$1 AND period_start='2026-11-09' ORDER BY id", [course])).rows, before);
        });
        await t.test('successful publish/unpublish/delete have JWT audit; denied, no-op and forced failures roll back', async () => {
            const course = (await env.owner.query("INSERT INTO courses(title,instructor_id,status) VALUES('QA audit',$1,'draft') RETURNING id", [env.users.instructor.id])).rows[0].id;
            const route = `/courses/${course}`;
            await env.request('PATCH', route, { status: 'published', actorId: env.users.E.id });
            await env.request('PATCH', route, { status: 'published' });
            await env.request('PATCH', route, { title: 'QA title only' });
            await env.request('PATCH', route, { status: 'draft' }, 'otherInstructor', 403);
            await env.request('PATCH', route, { status: 'draft' }, 'std_01', 403);
            await env.request('PATCH', route, { status: 'draft' });
            const before = (await env.owner.query('SELECT * FROM audit_logs ORDER BY id')).rows;
            assert.deepEqual(before.map(row => row.action).sort(), ['course.published', 'course.unpublished']);
            for (const row of before) {
                assert.equal(row.actor_id, env.users.instructor.id); assert.equal(row.resource_type, 'course'); assert.equal(row.resource_id, course);
                assert.deepEqual(Object.keys(row).sort(), ['action', 'actor_id', 'created_at', 'id', 'resource_id', 'resource_type']);
            }
            await env.owner.query("CREATE FUNCTION qa_reject_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'QA forced audit failure'; END $$");
            await env.owner.query('CREATE TRIGGER qa_reject_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION qa_reject_audit()');
            for (const [method, body] of [['PATCH', { status: 'published' }], ['DELETE', undefined]]) {
                const error = await env.request(method, route, body, 'instructor', 500);
                assert.equal(JSON.stringify(error).includes('QA forced audit failure'), false);
                assert.equal((await env.owner.query('SELECT status FROM courses WHERE id=$1', [course])).rows[0].status, 'draft');
                assert.deepEqual((await env.owner.query('SELECT * FROM audit_logs ORDER BY id')).rows, before);
            }
            await env.owner.query('DROP TRIGGER qa_reject_audit ON audit_logs');
            await env.request('DELETE', route, undefined, 'instructor', 204);
            await env.request('DELETE', route, undefined, 'instructor', 404);
            assert.equal((await env.owner.query('SELECT count(*)::int AS n FROM courses WHERE id=$1', [course])).rows[0].n, 0);
            const deleted = (await env.owner.query("SELECT actor_id,action,resource_id FROM audit_logs WHERE resource_id=$1 AND action='course.deleted'", [course])).rows;
            assert.deepEqual(deleted, [{ actor_id: env.users.instructor.id, action: 'course.deleted', resource_id: course }]);
        });
    } finally { await env.close(); }
});
