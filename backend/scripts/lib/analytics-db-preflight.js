const { readFileSync } = require('node:fs');
const path = require('node:path');
const migrationPath = path.join(__dirname, '../../../migrations/006_analytics_foundation.sql');
function preflightSql() {
    const source = readFileSync(migrationPath, 'utf8');
    const begin = '-- S6_PREFLIGHT_BEGIN', end = '-- S6_PREFLIGHT_END';
    const start = source.indexOf(begin), finish = source.indexOf(end);
    if (start < 0 || finish <= start) throw new Error('S6_PREFLIGHT_SOURCE_INVALID');
    return source.slice(start + begin.length, finish);
}
const sourceTables = ['courses', 'enrollments', 'modules', 'lessons', 'submissions',
    'quizzes', 'questions', 'answers', 'lesson_progress', 'video_assets', 'watch_sessions'];
async function roleReport(client, role, kind) {
    const schema = (await client.query('SELECT current_schema() AS name')).rows[0].name;
    const flags = (await client.query(`SELECT rolname,rolcanlogin,rolsuper,rolcreatedb,rolcreaterole,rolreplication,rolbypassrls
        FROM pg_roles WHERE rolname=$1`, [role])).rows[0];
    if (!flags) return { role, kind, status: 'FAIL', checks: [{ name: 'role_exists', pass: false }] };
    const checks = [];
    const check = async (name, sql, parameters, expected = true) => {
        const actual = (await client.query(sql, parameters)).rows[0].allowed;
        checks.push({ name, pass: actual === expected, expected, actual });
    };
    checks.push({ name: 'no_administration', pass: !flags.rolsuper && !flags.rolcreatedb &&
        !flags.rolcreaterole && !flags.rolreplication && !flags.rolbypassrls });
    checks.push({ name: 'login_role', pass: flags.rolcanlogin });
    await check('database_connect', 'SELECT has_database_privilege($1,current_database(),\'CONNECT\') AS allowed', [role]);
    await check('no_database_ownership', `SELECT EXISTS (SELECT 1 FROM pg_database d
        JOIN pg_roles r ON r.oid=d.datdba WHERE d.datname=current_database() AND r.rolname=$1) AS allowed`, [role], false);
    await check('no_privileged_membership', `SELECT EXISTS (SELECT 1 FROM pg_roles r
        WHERE r.rolname<>$1 AND pg_has_role($1,r.oid,'MEMBER') AND
          (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication OR r.rolbypassrls OR
           r.oid IN (SELECT datdba FROM pg_database WHERE datname=current_database()) OR
           r.oid IN (SELECT nspowner FROM pg_namespace WHERE nspname=$2) OR
           r.oid IN (SELECT c.relowner FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
                     WHERE n.nspname=$2 AND c.relname IN ('watch_sessions','analytics_snapshots','audit_logs')) OR
           has_table_privilege(r.oid,format('%I.%I',$2::text,$3::text),'UPDATE,DELETE,TRUNCATE') OR
           has_any_column_privilege(r.oid,format('%I.%I',$2::text,$3::text),'UPDATE') OR
           ($4::boolean AND (
             has_table_privilege(r.oid,format('%I.courses',$2::text),'UPDATE') OR
             EXISTS (SELECT 1 FROM pg_attribute a
               WHERE a.attrelid=format('%I.courses',$2::text)::regclass AND a.attnum>0
                 AND NOT a.attisdropped AND a.attname<>'id'
                 AND has_column_privilege(r.oid,a.attrelid,a.attnum,'UPDATE')))))) AS allowed`,
        [role, schema, kind === 'runtime' ? 'audit_logs' : 'analytics_snapshots', kind === 'snapshot'], false);
    await check('schema_usage', 'SELECT has_schema_privilege($1,$2,\'USAGE\') AS allowed', [role, schema]);
    await check('no_schema_create', 'SELECT has_schema_privilege($1,$2,\'CREATE\') AS allowed', [role, schema], false);
    const table = (name, privilege, expected = true) => check(`${name}:${privilege}`,
        'SELECT has_table_privilege($1,format(\'%I.%I\',$2::text,$3::text),$4) AS allowed',
        [role, schema, name, privilege], expected);
    // Table ACLs do not include grants on individual columns. Both scopes must
    // be checked, including PUBLIC/inherited access and SET ROLE via NOINHERIT.
    const noColumnUpdate = name => check(`${name}:UPDATE(any_column)`,
        "SELECT has_any_column_privilege($1,format('%I.%I',$2::text,$3::text),'UPDATE') AS allowed",
        [role, schema, name], false);
    if (kind === 'runtime') {
        for (const privilege of ['SELECT', 'INSERT', 'UPDATE']) await table('watch_sessions', privilege);
        await table('audit_logs', 'INSERT');
        for (const privilege of ['UPDATE', 'DELETE', 'TRUNCATE']) await table('audit_logs', privilege, false);
        await noColumnUpdate('audit_logs');
    } else {
        for (const name of sourceTables) await table(name, 'SELECT');
        for (const privilege of ['SELECT', 'INSERT']) await table('analytics_snapshots', privilege);
        for (const privilege of ['UPDATE', 'DELETE', 'TRUNCATE']) await table('analytics_snapshots', privilege, false);
        await noColumnUpdate('analytics_snapshots');
        await table('courses', 'UPDATE', false);
        await check('courses:no_update_except_id', `SELECT EXISTS (SELECT 1 FROM pg_attribute a
            WHERE a.attrelid=format('%I.courses',$2::text)::regclass AND a.attnum>0
              AND NOT a.attisdropped AND a.attname<>'id'
              AND has_column_privilege($1,a.attrelid,a.attnum,'UPDATE')) AS allowed`, [role, schema], false);
        await check('courses:locking_update_column',
            'SELECT has_any_column_privilege($1,format(\'%I.courses\',$2::text),\'UPDATE\') AS allowed', [role, schema]);
    }
    return { role, kind, status: checks.every(row => row.pass) ? 'PASS' : 'FAIL', checks };
}
async function preflight(db, { runtimeRole, snapshotRole } = {}) {
    const client = await db.connect();
    try {
        await client.query('BEGIN READ ONLY');
        await client.query(preflightSql());
        const environment = (await client.query(`SELECT current_database() AS database,
            current_user AS operator,current_schema() AS schema,current_setting('transaction_read_only') AS read_only,
            current_setting('server_version') AS postgres_version`)).rows[0];
        const counts = (await client.query(`SELECT
            (SELECT count(*) FROM watch_sessions)::text AS watch_sessions,
            (SELECT count(*) FROM analytics_snapshots)::text AS analytics_snapshots,
            (SELECT count(*) FROM audit_logs)::text AS audit_logs`)).rows[0];
        const roles = [];
        if (runtimeRole) roles.push(await roleReport(client, runtimeRole, 'runtime'));
        if (snapshotRole) roles.push(await roleReport(client, snapshotRole, 'snapshot'));
        await client.query('ROLLBACK');
        return { status: roles.every(role => role.status === 'PASS') ? 'PASS' : 'FAIL',
            recordedAt: new Date().toISOString(), permissionsChecked: roles.length > 0, environment, counts, roles };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally { client.release(); }
}
module.exports = { preflightSql, preflight, roleReport, sourceTables };
