'use strict';
// Read-only snapshot through the backend's configuration. Never seed or migrate.
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const expected = {
  courseId: '1ad2af83-de44-5cd8-a5f0-63ec34066177',
  seedSha: 'f8f4b24683ca4dd489871bb94fc1e1bddd4007e9',
  totalStudents: 5, submittedStudentQuizPairs: 3, averageScore: 83.33, passRate: 66.67,
  progress: { new: 0, active: 0, failed: 50, passed: 100, sticky: 100 },
};
const runtimeTables = ['users', 'courses', 'modules', 'lessons', 'video_assets',
  'enrollments', 'quizzes', 'questions', 'options', 'submissions', 'answers',
  'answer_options', 'lesson_progress'];

function optionsFrom(args) {
  const result = { operator: '', phase: 'before', database: 'edutrack_integration', role: 'edutrack_backend_an' };
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i].replace(/^--/, '');
    if (!args[i].startsWith('--') || !Object.hasOwn(result, key) || !args[i + 1] || args[i + 1].startsWith('--'))
      throw new Error('Invalid options');
    result[key] = args[i + 1];
  }
  if (!result.operator || !['before', 'after'].includes(result.phase)) throw new Error('Specify operator and phase');
  return result;
}
function sourceSha() {
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return null; }
}
function fingerprint(snapshot) {
  const ordered = {};
  for (const table of Object.keys(snapshot).sort())
    ordered[table] = snapshot[table].map(row => JSON.stringify(row)).sort();
  return createHash('sha256').update(JSON.stringify(ordered)).digest('hex');
}

async function main() {
  const report = { recordedAt: new Date().toISOString(), sourceSha: sourceSha(),
    scope: 'backend configuration; read-only DB snapshot; no HTTP/UI acceptance',
    seedSourceSha: expected.seedSha, seedExecutedAt: null, checks: [] };
  let pool, client, transaction = false;
  const check = (name, passed) => report.checks.push({ name, passed: Boolean(passed) });
  try {
    const options = optionsFrom(process.argv.slice(2));
    report.operator = options.operator;
    report.phase = options.phase;
    // Reuse exactly the backend loader, shell precedence and transport selection.
    pool = require('../backend/config/db').pool;
    client = await pool.connect();
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    transaction = true;
    await client.query("SET LOCAL statement_timeout = '15s'");
    await client.query("SET LOCAL lock_timeout = '5s'");
    report.connection = (await client.query(`SELECT current_database() AS database,
      current_user AS role, current_setting('server_version') AS postgres_version,
      current_setting('transaction_read_only') AS transaction_read_only`)).rows[0];
    check('expected database', report.connection.database === options.database);
    check('expected runtime role', report.connection.role === options.role);
    check('read-only transaction', report.connection.transaction_read_only === 'on');
    if (report.checks.some(item => !item.passed)) throw new Error('Unexpected identity');

    report.roleFlags = (await client.query(`SELECT rolcanlogin, rolsuper, rolcreatedb,
      rolcreaterole, rolreplication, rolbypassrls,
      has_schema_privilege(current_user, 'public', 'USAGE') AS schema_usage,
      has_schema_privilege(current_user, 'public', 'CREATE') AS schema_create
      FROM pg_roles WHERE rolname = current_user`)).rows[0];
    const flags = report.roleFlags;
    check('LOGIN and schema USAGE', flags.rolcanlogin && flags.schema_usage);
    check('no administrative flags or schema CREATE',
      ['rolsuper', 'rolcreatedb', 'rolcreaterole', 'rolreplication', 'rolbypassrls', 'schema_create'].every(key => flags[key] === false));
    report.ownership = (await client.query(`SELECT
      pg_has_role(current_user, d.datdba, 'USAGE') AS owns_database,
      EXISTS (SELECT 1 FROM pg_namespace n WHERE n.nspname='public'
        AND pg_has_role(current_user,n.nspowner,'USAGE')) AS owns_public_schema,
      EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relname=ANY($1::text[])
        AND pg_has_role(current_user,c.relowner,'USAGE')) AS owns_application_table
      FROM pg_database d WHERE d.datname=current_database()`, [runtimeTables])).rows[0];
    check('no database/schema/application table ownership, including inherited roles',
      Object.values(report.ownership).every(value => value === false));
    report.tablePrivileges = (await client.query(`SELECT name AS table_name,
      to_regclass(format('public.%I', name)) IS NOT NULL AS present,
      CASE WHEN to_regclass(format('public.%I', name)) IS NOT NULL
        THEN has_table_privilege(current_user, format('public.%I', name), 'SELECT') ELSE false END AS can_select,
      CASE WHEN to_regclass(format('public.%I', name)) IS NOT NULL
        THEN has_table_privilege(current_user, format('public.%I', name), 'INSERT') ELSE false END AS can_insert,
      CASE WHEN to_regclass(format('public.%I', name)) IS NOT NULL
        THEN has_table_privilege(current_user, format('public.%I', name), 'UPDATE') ELSE false END AS can_update,
      CASE WHEN to_regclass(format('public.%I', name)) IS NOT NULL
        THEN has_table_privilege(current_user, format('public.%I', name), 'DELETE') ELSE false END AS can_delete
      FROM unnest($1::text[]) AS t(name) ORDER BY name`, [runtimeTables])).rows;
    check('DML privileges on all 13 application tables', report.tablePrivileges.length === 13 &&
      report.tablePrivileges.every(row => ['present', 'can_select', 'can_insert', 'can_update', 'can_delete'].every(key => row[key])));

    const { id, accounts } = require('./lib/sprint5-demo-data');
    const snapshot = {};
    const read = async (table, condition, values, columns = '*') => {
      snapshot[table] = (await client.query(`SELECT ${columns} FROM public.${table} WHERE ${condition}`, values)).rows;
      return snapshot[table];
    };
    const ids = table => snapshot[table].map(row => row.id);
    // No password hashes, tokens or connection URLs are read into this snapshot.
    await read('users', 'id = ANY($1::uuid[])', [accounts.map(([key]) => id(`user/${key}`))], 'id,email,role,status');
    check('eight original demo account identities', snapshot.users.length === 8 && accounts.every(([key, role]) =>
      snapshot.users.some(row => row.id === id(`user/${key}`) && row.role === role && row.status === 'active' && row.email === `s5.demo.${key}@example.test`)));
    await read('courses', 'id=$1', [expected.courseId]);
    await read('modules', 'course_id=$1', [expected.courseId]);
    await read('lessons', 'module_id=ANY($1::uuid[])', [ids('modules')]);
    await read('video_assets', 'lesson_id=ANY($1::uuid[])', [ids('lessons')], 'id,lesson_id,duration,status');
    await read('enrollments', 'course_id=$1', [expected.courseId]);
    await read('quizzes', 'lesson_id=ANY($1::uuid[])', [ids('lessons')]);
    await read('questions', 'quiz_id=ANY($1::uuid[])', [ids('quizzes')]);
    await read('options', 'question_id=ANY($1::uuid[])', [ids('questions')]);
    await read('submissions', 'quiz_id=ANY($1::uuid[])', [ids('quizzes')]);
    await read('answers', 'submission_id=ANY($1::uuid[])', [ids('submissions')]);
    await read('answer_options', 'answer_id=ANY($1::uuid[])', [ids('answers')]);
    await read('lesson_progress', 'lesson_id=ANY($1::uuid[])', [ids('lessons')]);
    const { analytics, summary } = require('../backend/services/course-summary.service');
    const metrics = await analytics(client, expected.courseId, { id: id('user/instructor'), role: 'instructor' }, 1, 20);
    report.baseline = { courseId: expected.courseId, metrics: {}, progress: {} };
    for (const key of ['totalStudents', 'submittedStudentQuizPairs', 'averageScore', 'passRate']) {
      report.baseline.metrics[key] = metrics[key];
      check(`baseline ${key}`, metrics[key] === expected[key]);
    }
    for (const [key, percent] of Object.entries(expected.progress)) {
      const progress = await summary(client, expected.courseId, id(`user/${key}`));
      report.baseline.progress[key] = progress;
      check(`baseline progress ${key}`, progress.percent === percent && progress.completed === ['passed', 'sticky'].includes(key));
    }
    const sticky = (await client.query(`SELECT score FROM public.submissions
      WHERE student_id=$1 AND quiz_id=$2 AND status='submitted'
      ORDER BY submitted_at DESC,id DESC LIMIT 1`, [id('user/sticky'), id('quiz')])).rows[0];
    report.baseline.stickyLatestScore = sticky ? Number(sticky.score) : null;
    check('sticky latest score remains 0', report.baseline.stickyLatestScore === 0);
    report.baseline.fingerprintSha256 = fingerprint(snapshot);
    report.baseline.fingerprintScope = '13 scoped tables; users only id/email/role/status; video assets only id/lesson_id/duration/status; excludes credentials and video URLs';
    report.baseline.rowCounts = Object.fromEntries(Object.entries(snapshot).map(([key, rows]) => [key, rows.length]));
    report.protectedFixtures = {
      courses: (await client.query('SELECT id,status FROM public.courses WHERE id=ANY($1::uuid[]) ORDER BY id', [[
        '578a4af8-42f5-4ffb-93f1-2d6c13fe88ec', '1669375b-583c-5433-a434-a4e0dbb41845', '795e5d8c-02de-47cd-b6d5-8276a000c93f',
      ]])).rows,
      quizzes: (await client.query('SELECT id,lesson_id,status FROM public.quizzes WHERE id=ANY($1::uuid[]) ORDER BY id', [[
        '669c3db6-956c-4f59-9595-0f2f99b5ff51', 'a385ae6a-38d3-487f-8fb6-eccafa2eb51b', 'da65ce70-707a-4bf5-8231-93455c458d8c',
      ]])).rows,
    };
    report.status = report.checks.every(item => item.passed) ? 'PASS' : 'FAIL';
  } catch (error) {
    report.status = 'FAIL';
    report.error = 'Verification incomplete. Check options, private backend configuration, permissions, network and fixture state. Credentials and raw errors are intentionally omitted.';
    if (/^[A-Z0-9_]{2,40}$/.test(error.code || '')) report.errorCode = error.code;
  } finally {
    if (client) {
      if (transaction) { try { await client.query('ROLLBACK'); } catch { report.status = 'FAIL'; report.cleanupError = 'Read-only transaction cleanup failed.'; } }
      client.release();
    }
    if (pool) { try { await pool.end(); } catch { report.status = 'FAIL'; report.cleanupError = 'Pool cleanup failed.'; } }
  }
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== 'PASS') process.exitCode = 1;
}

main().catch(() => {
  console.error('Runtime verification failed. No credentials or raw errors are printed.');
  process.exitCode = 1;
});
