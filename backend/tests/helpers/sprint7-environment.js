// Technical Backend fixture infrastructure, not Linh's independent ground truth.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { Pool } = require('pg');
const { createApp } = require('../../index');
const { createTokenService } = require('../../services/token.service');
const root = path.resolve(__dirname, '../../..');
const testUrl = process.env.S7_TEST_DATABASE_URL || (process.env.CI === 'true' ? process.env.DATABASE_URL : null);
async function openEnvironment() {
    const url = new URL(testUrl);
    assert.ok(['postgres:', 'postgresql:'].includes(url.protocol) && !url.search &&
        ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) &&
        (/test|qa/i.test(url.pathname) || process.env.CI === 'true' && url.pathname === '/edutrack_lms'), 'Loopback test database required');
    const schema = 's7_quan_' + randomBytes(8).toString('hex'), role = schema + '_reader';
    const owner = new Pool({ connectionString: testUrl, options: `-c search_path=${schema},public -c timezone=UTC` });
    let reader, server, created = false, roleCreated = false;
    const tokenService = createTokenService({ accessSecret: randomBytes(32).toString('hex'), refreshSecret: randomBytes(32).toString('hex') });
    const clock = () => new Date('2026-11-09T12:00:00.000Z');
    async function close() {
        if (server) await new Promise(resolve => server.close(resolve));
        if (reader) await reader.end();
        if (created) await owner.query(`DROP SCHEMA ${schema} CASCADE`);
        if (roleCreated) await owner.query(`DROP ROLE ${role}`);
        await owner.end();
    }
    try {
        await owner.query(`CREATE SCHEMA ${schema}`); created = true;
        for (const file of fs.readdirSync(path.join(root, 'migrations')).filter(n => n.endsWith('.sql')).sort())
            await owner.query(fs.readFileSync(path.join(root, 'migrations', file), 'utf8'));
        const password = randomBytes(24).toString('hex');
        const createRole = (await owner.query("SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD %L',$1::text,$2::text) AS sql", [role, password])).rows[0].sql;
        await owner.query(createRole); roleCreated = true;
        await owner.query(`GRANT USAGE ON SCHEMA ${schema} TO ${role}; GRANT SELECT ON ALL TABLES IN SCHEMA ${schema} TO ${role}`);
        const connection = new URL(url); connection.username = role; connection.password = password;
        reader = new Pool({ connectionString: connection.toString(), options: `-c search_path=${schema},public -c timezone=Asia/Ho_Chi_Minh` });
        const start = async (enabled = true) => {
            if (server) await new Promise(resolve => server.close(resolve));
            server = createApp({ db: reader, tokenService, advancedAnalytics: { enabled, clock } }).listen(0, '127.0.0.1');
            await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
        };
        const addUser = async (name, userRole = 'student') => (await owner.query(
            "INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,'synthetic-unused',$3) RETURNING id,role",
            [name, name + '@sprint7.test', userRole])).rows[0];
        const instructor = await addUser('instructor', 'instructor'), other = await addUser('other', 'instructor');
        const student = await addUser('student'), admin = await addUser('admin', 'admin');
        const request = async (route, actor = instructor, status = 200, extraHeaders = {}) => {
            const token = actor ? tokenService.issueTokenPair(actor).accessToken : null;
            const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${route}`, {
                headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...extraHeaders },
            });
            const body = await response.json();
            assert.equal(response.status, status, `${route}: ${JSON.stringify(body)}`);
            return { body, headers: response.headers };
        };
        const addCourse = async (title = 'Technical fixture') => (await owner.query(
            "INSERT INTO courses(instructor_id,title,status) VALUES($1,$2,'published') RETURNING id", [instructor.id, title])).rows[0].id;
        const addModule = async (course, order = 0) => (await owner.query(
            "INSERT INTO modules(course_id,title,order_index) VALUES($1,'Module',$2) RETURNING id", [course, order])).rows[0].id;
        const addLesson = async (module, type, order = 0, required = true) => (await owner.query(
            "INSERT INTO lessons(module_id,title,type,order_index,required) VALUES($1,$2,$3,$4,$5) RETURNING id", [module, `Lesson ${type}`, type, order, required])).rows[0].id;
        const addQuiz = async (lesson) => (await owner.query(
            "INSERT INTO quizzes(lesson_id,title,max_attempts,status) VALUES($1,'Quiz title differs',20,'published') RETURNING id", [lesson])).rows[0].id;
        const enroll = async (course, learner, status = 'active', at = '2026-10-01T00:00:00') => owner.query(
            'INSERT INTO enrollments(course_id,student_id,status,enrolled_at) VALUES($1,$2,$3,$4)', [course, learner.id, status, at]);
        const submit = async (quiz, learner, attempt, score, status = 'submitted') => (await owner.query(
            'INSERT INTO submissions(quiz_id,student_id,attempt_no,score,status,submitted_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',
            [quiz, learner.id, attempt, score, status, status === 'submitted' ? '2026-11-01T00:00:00' : null])).rows[0].id;
        await start();
        return { owner, reader, schema, role, start, close, clock, tokenService, instructor, other, student, admin,
            request, addUser, addCourse, addModule, addLesson, addQuiz, enroll, submit };
    } catch (error) { await close(); throw error; }
}
module.exports = { testUrl, openEnvironment };
