// Opt-in local integration harness. No production imports reference this file.
// Owner bootstraps fixtures; all browser/API SQL uses the restricted runtime.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { createRequire } = require('node:module');
const { execFileSync } = require('node:child_process');
const { Pool } = require('pg');
const root = path.resolve(__dirname, '../../..');
const productRoot = path.resolve(process.env.S6_PRODUCT_PATH || root);
const requireBackend = createRequire(path.join(productRoot, 'backend/index.js'));
const express = requireBackend('express');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const literal = value => "'" + value.replaceAll("'", "''") + "'";

async function main() {
  const productSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: productRoot, encoding: 'utf8' }).trim();
  if (productSha !== '01a3c63f35b0c4ca36d8214911a712592a663925') throw new Error('Use the exact handed-off Backend head.');
  execFileSync('git', ['diff', '--exit-code', 'HEAD', '--', 'frontend', 'backend', 'migrations'], { cwd: productRoot, stdio: 'pipe' });
  const privateDir = process.env.S6_PRIVATE_DIR;
  if (!privateDir || !process.env.S6_MEDIA_FILE) throw new Error('Private local configuration and media are required.');
  const cfg = JSON.parse(fs.readFileSync(path.join(privateDir, 'database.json'), 'utf8'));
  if (!['127.0.0.1', 'localhost'].includes(cfg.host) || cfg.database !== 'an_s6_test_20261102' || cfg.port !== 55437) {
    throw new Error('Only the dedicated local test database is permitted.');
  }
  const schema = 'an_s6_probe_' + randomBytes(6).toString('hex');
  const owner = new Pool({ host: cfg.host, port: cfg.port, database: cfg.database, user: cfg.user, password: cfg.password,
    options: `-c search_path=${schema},public` });
  await owner.query(`CREATE SCHEMA ${schema}`);
  await owner.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC');
  const client = await owner.connect();
  try {
    for (const file of fs.readdirSync(path.join(productRoot, 'migrations')).filter(f => /^\d+.*\.sql$/.test(f)).sort()) {
      await client.query(fs.readFileSync(path.join(productRoot, 'migrations', file), 'utf8'));
    }
  } finally { client.release(); }
  for (const [name, password] of [[cfg.runtimeUser, cfg.runtimePassword], [cfg.operatorUser, cfg.operatorPassword]]) {
    if (!/^an_s6_[a-z]+$/.test(name)) throw new Error('Unexpected local role name.');
    const exists = (await owner.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [name])).rowCount;
    await owner.query(`${exists ? 'ALTER' : 'CREATE'} ROLE ${name} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD ${literal(password)}`);
    await owner.query(`GRANT CONNECT ON DATABASE ${cfg.database} TO ${name}`);
    await owner.query(`GRANT USAGE ON SCHEMA ${schema} TO ${name}`);
  }
  const business = ['users', 'courses', 'modules', 'lessons', 'video_assets', 'quizzes', 'questions', 'options',
    'enrollments', 'submissions', 'answers', 'answer_options', 'lesson_progress'];
  const qualified = names => names.map(n => `${schema}.${n}`).join(',');
  await owner.query(`GRANT SELECT,INSERT,UPDATE,DELETE ON ${qualified(business)} TO ${cfg.runtimeUser}`);
  await owner.query(`GRANT SELECT,INSERT,UPDATE ON ${schema}.watch_sessions TO ${cfg.runtimeUser}`);
  await owner.query(`GRANT INSERT ON ${schema}.audit_logs TO ${cfg.runtimeUser}`);
  const { sourceTables, preflight } = requireBackend('./scripts/lib/analytics-db-preflight');
  await owner.query(`GRANT SELECT ON ${qualified(sourceTables)} TO ${cfg.operatorUser}`);
  await owner.query(`GRANT SELECT,INSERT ON ${schema}.analytics_snapshots TO ${cfg.operatorUser}`);
  await owner.query(`GRANT UPDATE(id) ON ${schema}.courses TO ${cfg.operatorUser}`);
  const report = await preflight(owner, { runtimeRole: cfg.runtimeUser, snapshotRole: cfg.operatorUser });
  if (report.status !== 'PASS' || !report.permissionsChecked) throw new Error('Role preflight failed.');

  const { createTechnicalFixture } = requireBackend('./scripts/lib/sprint6-db-fixture');
  const fixture = await createTechnicalFixture(owner, { tag: 'AN_HEAD_01A3C63', sourceSha: '01a3c63f35b0c4ca36d8214911a712592a663925' });
  const instructor = fixture.safeReport.accounts.find(a => a.role === 'instructor');
  const student = fixture.safeReport.accounts.find(a => a.role === 'student');
  const emptyOwner = (await owner.query("INSERT INTO users(name,email,password_hash,role) VALUES('Empty owner','empty@an-probe.test','unused','instructor') RETURNING id,role")).rows[0];
  const createCourse = async title => (await owner.query("INSERT INTO courses(instructor_id,title,status) VALUES($1,$2,'published') RETURNING id,title", [instructor.id, title])).rows[0];
  const addVideo = async (moduleId, title, order) => {
    const lesson = (await owner.query("INSERT INTO lessons(module_id,title,type,order_index,required) VALUES($1,$2,'video',$3,true) RETURNING id,title", [moduleId, title, order])).rows[0];
    lesson.videoId = (await owner.query("INSERT INTO video_assets(lesson_id,storage_url,duration,status) VALUES($1,$2,120,'ready') RETURNING id", [lesson.id, `http://127.0.0.1:5197/__media/${lesson.id}${path.extname(process.env.S6_MEDIA_FILE)}`])).rows[0].id;
    return lesson;
  };
  const paginated = await createCourse('[AN] Pagination 23 students');
  const moduleId = (await owner.query("INSERT INTO modules(course_id,title,order_index) VALUES($1,'Pagination module',0) RETURNING id", [paginated.id])).rows[0].id;
  const required = await addVideo(moduleId, 'Pagination video', 0);
  const pupils = (await owner.query("INSERT INTO users(name,email,password_hash,role) SELECT 'Pagination student '||lpad(n::text,2,'0'),'page'||n||'@an-probe.test','unused','student' FROM generate_series(1,23) n RETURNING id")).rows;
  for (const pupil of pupils) await owner.query('INSERT INTO enrollments(student_id,course_id) VALUES($1,$2)', [pupil.id, paginated.id]);
  await owner.query('INSERT INTO lesson_progress(student_id,lesson_id,percent,completed,last_position) VALUES($1,$2,100,true,120)', [pupils[0].id, required.id]);
  await owner.query("INSERT INTO watch_sessions(student_id,video_id,started_at,tracking_started_at,session_watch_seconds,max_position) VALUES($1,$2,clock_timestamp() AT TIME ZONE 'UTC',clock_timestamp(),0,0)", [pupils[0].id, required.videoId]);
  paginated.expected = { totalStudents: 23, submittedStudentQuizPairs: 0, averageScore: null, passRate: null, completionRate: 4.35, totalWatchTime: 0 };
  const zeroResults = await createCourse('[AN] Known zero results');
  const zeroModule = (await owner.query("INSERT INTO modules(course_id,title,order_index) VALUES($1,'Known zero',0) RETURNING id", [zeroResults.id])).rows[0].id;
  const quizLesson = (await owner.query("INSERT INTO lessons(module_id,title,type,order_index) VALUES($1,'Zero quiz','quiz',0) RETURNING id", [zeroModule])).rows[0].id;
  const quiz = (await owner.query("INSERT INTO quizzes(lesson_id,title,status,max_attempts) VALUES($1,'Zero quiz','published',1) RETURNING id", [quizLesson])).rows[0].id;
  const question = (await owner.query("INSERT INTO questions(quiz_id,text,points,order_index) VALUES($1,'Zero answer',1,0) RETURNING id", [quiz])).rows[0].id;
  const submission = (await owner.query("INSERT INTO submissions(quiz_id,student_id,attempt_no,status,score,submitted_at) VALUES($1,$2,1,'submitted',0,now()) RETURNING id", [quiz, student.id])).rows[0].id;
  await owner.query('INSERT INTO answers(submission_id,question_id,awarded_points) VALUES($1,$2,0)', [submission, question]);
  await owner.query('INSERT INTO enrollments(student_id,course_id) VALUES($1,$2)', [student.id, zeroResults.id]);
  const zeroVideo = await addVideo(zeroModule, 'Zero counter', 1);
  await owner.query('UPDATE lessons SET required=false WHERE id=$1', [zeroVideo.id]);
  await owner.query("INSERT INTO watch_sessions(student_id,video_id,started_at,tracking_started_at,session_watch_seconds,max_position) VALUES($1,$2,clock_timestamp() AT TIME ZONE 'UTC',clock_timestamp(),0,0)", [student.id, zeroVideo.videoId]);
  zeroResults.expected = { totalStudents: 1, submittedStudentQuizPairs: 1, averageScore: 0, passRate: 0, completionRate: 0, totalWatchTime: 0 };
  const playback = {};
  for (const name of ['play-pause', 'seek-rate', 'buffer', 'retry', 'change']) {
    const course = await createCourse(`[AN telemetry] ${name}`);
    const mod = (await owner.query("INSERT INTO modules(course_id,title,order_index) VALUES($1,'Playback',0) RETURNING id", [course.id])).rows[0].id;
    await owner.query('INSERT INTO enrollments(student_id,course_id) VALUES($1,$2)', [student.id, course.id]);
    course.lessons = [await addVideo(mod, `${name} video A`, 0)];
    if (name === 'change') course.lessons.push(await addVideo(mod, `${name} video B`, 1));
    playback[name] = course;
  }
  const runtimeConfig = { host: cfg.host, port: cfg.port, database: cfg.database,
    user: cfg.runtimeUser, password: cfg.runtimePassword, options: `-c search_path=${schema},public` };
  const runtime = new Pool(runtimeConfig);
  const who = (await runtime.query("SELECT current_user AS role,current_schema() AS schema,rolsuper AS superuser FROM pg_roles WHERE rolname=current_user")).rows[0];
  if (who.role !== cfg.runtimeUser || who.superuser) throw new Error('Runtime must be a restricted LOGIN.');
  const dbUrl = new URL('postgresql://127.0.0.1');
  dbUrl.port = String(cfg.port); dbUrl.pathname = '/' + cfg.database; dbUrl.username = cfg.runtimeUser; dbUrl.password = cfg.runtimePassword;
  for (const key of ['DATABASE_URL', 'QUIZ_TEST_DATABASE_URL', 'PROGRESS_TEST_DATABASE_URL', 'VIDEO_TEST_DATABASE_URL', 'TEST_DATABASE_URL', 'ANALYTICS_TEST_DATABASE_URL']) process.env[key] = dbUrl.toString();
  process.env.DATABASE_TRANSPORT = 'tcp'; process.env.PGOPTIONS = `-c search_path=${schema},public`;
  const { createApp, pool: defaultPool } = requireBackend('./index');
  const { createTokenService } = requireBackend('./services/token.service');
  const tokenService = createTokenService({ accessSecret: randomBytes(32).toString('hex'), refreshSecret: randomBytes(32).toString('hex') });
  fs.writeFileSync(path.join(privateDir, 'session.json'), JSON.stringify({
    schema, productSha, instructorToken: tokenService.issueTokenPair(instructor).accessToken,
    studentToken: tokenService.issueTokenPair(student).accessToken,
    emptyOwnerToken: tokenService.issueTokenPair(emptyOwner).accessToken,
    studentId: student.id, cases: fixture.safeReport.cases, paginated, zeroResults, playback,
  }), { mode: 0o600 });
  const out = path.resolve(process.env.S6_EVIDENCE_DIR || path.join(root, 'docs/evidence/sprint6-an-integration-20261102'));
  fs.mkdirSync(out, { recursive: true });
  fs.rmSync(path.join(out, 'results.json'), { force: true });
  fs.writeFileSync(path.join(out, 'role-preflight.json'), JSON.stringify({ ...report, apiConnection: who }, null, 2) + '\n');

  const state = { blockMedia: false, failAnalytics: 0, delayAnalytics: 0, dropWatchResponse: 0 };
  const observations = [];
  const app = express(); app.use(express.json());
  app.get('/__probe/ready', (_req, res) => res.json({ ready: true }));
  app.post('/__probe/control', (req, res) => {
    for (const key of Object.keys(state)) if (Object.hasOwn(req.body, key)) state[key] = req.body[key];
    res.json({ ...state });
  });
  app.get('/__probe/observations', (_req, res) => res.json(observations));
  app.get('/__media/:file', async (req, res) => {
    const filename = process.env.S6_MEDIA_FILE, size = fs.statSync(filename).size;
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
    const start = range ? Number(range[1]) : 0, end = range && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (start > end || start >= size) return res.status(416).set('Content-Range', `bytes */${size}`).end();
    res.status(range ? 206 : 200).set({ 'Content-Type': filename.endsWith('.mp4') ? 'video/mp4' : 'video/webm', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', 'Content-Length': String(end - start + 1), ...(range ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}) });
    const fd = fs.openSync(filename, 'r');
    try {
      for (let offset = start; offset <= end && !res.destroyed; offset += 32768) {
        while (state.blockMedia && offset >= 524288 && !res.destroyed) await delay(30);
        if (res.destroyed) break;
        const buffer = Buffer.alloc(Math.min(32768, end - offset + 1));
        fs.readSync(fd, buffer, 0, buffer.length, offset);
        res.write(buffer); await delay(2);
      }
      if (!res.destroyed) res.end();
    } finally { fs.closeSync(fd); }
  });
  const api = createApp({ db: runtime, tokenService, progressLogger: { info() {}, warn() {} } });
  app.use(async (req, res, next) => {
    if (!req.path.startsWith('/api/')) return next();
    if (req.path.endsWith('/analytics')) {
      if (state.failAnalytics > 0) { state.failAnalytics--; return res.status(503).json({ code: 'LOCAL_TEST_TRANSPORT_FAILURE', message: 'Injected transport outage for UI error/retry.' }); }
      if (state.delayAnalytics > 0) await delay(state.delayAnalytics);
    }
    if (req.path.includes('/watch-sessions')) {
      const item = { method: req.method, path: req.path, sample: req.body, at: new Date().toISOString() };
      observations.push(item);
      const sendJson = res.json.bind(res);
      res.json = body => {
        item.status = res.statusCode;
        item.saved = body;
        if (req.method === 'PUT' && res.statusCode === 200 && state.dropWatchResponse > 0) {
          state.dropWatchResponse--; item.deliberatelyLostResponse = true; res.destroy(); return res;
        }
        return sendJson(body);
      };
    }
    // body has already been parsed by the harness; the actual API receives it.
    return api(req, res, next);
  });
  app.use(express.static(path.join(productRoot, 'frontend/dist')));
  app.get('/{*path}', (_req, res) => res.sendFile(path.join(productRoot, 'frontend/dist/index.html')));
  const server = app.listen(5197, '127.0.0.1', () => console.log('Integrated head ready; API uses restricted runtime; owner/operator never enter browser.'));
  const stop = () => {
    state.blockMedia = false;
    fs.rmSync(path.join(privateDir, 'session.json'), { force: true });
    server.close(async () => { await runtime.end(); await owner.end(); await defaultPool.end(); });
  };
  process.once('SIGTERM', stop); process.once('SIGINT', stop);
}
main().catch(error => { console.error('Local integration setup failed:', error.code || error.name); process.exit(1); });
