'use strict';
// Runs in the pinned candidate image, with only the private kit and new target.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const { Pool } = require('/app/backend/node_modules/pg');
const { inventory, normalizedConstraints } = require('/kit/inventory.cjs');
const { preflight } = require('/app/backend/scripts/lib/analytics-db-preflight');
const { captureDailySnapshot } = require('/app/backend/services/analytics-snapshot.service');
const kit = JSON.parse(fs.readFileSync('/kit/manifest.json'));
const baseline = JSON.parse(fs.readFileSync('/kit/frozen-catalog-data.json'));
const roleNames = ['edutrack_local_runtime', 'edutrack_local_snapshot', 'postgres'];
const pools = [];
const secret = name => fs.readFileSync('/kit/config/' + name, 'utf8').trim();
const pool = (role = 'postgres', database = kit.database, key = 'database_password') => {
  const p = new Pool({ host: 'database', port: 5432, database, user: role,
    password: secret(key), options: '-c search_path=public -c timezone=UTC', max: 3,
    connectionTimeoutMillis: 10000, statement_timeout: 15000 });
  pools.push(p);
  return p;
};
const save = (name, data) => fs.writeFileSync('/run/task/' + name,
  JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
function compare(a, b, excludeData = false) {
  for (const key of Object.keys(a)) {
    if (key === 'data' && excludeData) continue;
    assert.deepEqual(key === 'constraints' ? normalizedConstraints(a[key]) : a[key],
      key === 'constraints' ? normalizedConstraints(b[key]) : b[key], key);
  }
}
const options = { runtimeRole: 'edutrack_local_runtime', snapshotRole: 'edutrack_local_snapshot' };

async function identity(db) {
  const client = await db.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const result = (await client.query(`SELECT current_database() AS database,current_user AS role,
      current_schema() AS schema,to_json(current_schemas(false)) AS effective_schemas,
      current_setting('search_path') AS search_path,
      current_setting('transaction_read_only') AS transaction_read_only,
      current_setting('server_version') AS postgres_version,
      (SELECT rolinherit FROM pg_roles WHERE rolname=current_user) AS inherit`)).rows[0];
    assert.equal(result.database, kit.database);
    assert.equal(result.schema, 'public');
    assert.deepEqual(result.effective_schemas, ['public']);
    assert.equal(result.transaction_read_only, 'on');
    return result;
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

async function roles() {
  const admin = pool('postgres', 'postgres');
  const id = (await admin.query('SELECT system_identifier::text AS id FROM pg_control_system()')).rows[0].id;
  assert.notEqual(id, kit.sourceSystemIdentifier, 'new cluster system identifier');
  assert.equal((await admin.query('SELECT count(*)::int AS n FROM pg_database WHERE datname=$1', [kit.database])).rows[0].n, 0);
  const current = (await admin.query("SELECT rolname FROM pg_roles WHERE rolname !~ '^pg_' ORDER BY rolname")).rows.map(x => x.rolname);
  assert.deepEqual(current, ['postgres']);
  for (const [role, key] of [['edutrack_local_runtime', 'runtime_password'], ['edutrack_local_snapshot', 'snapshot_password']]) {
    const expected = baseline.roleAttributes.find(r => r.rolname === role);
    assert.ok(expected.rolcanlogin && !expected.rolinherit && !expected.rolsuper && !expected.rolcreatedb &&
      !expected.rolcreaterole && !expected.rolreplication && !expected.rolbypassrls && expected.rolconfig === null &&
      expected.rolvaliduntil === null && expected.rolconnlimit === -1);
    const statement = (await admin.query(`SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB
      NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD %L',$1::text,$2::text) AS sql`,
      [role, secret(key)])).rows[0].sql;
    await admin.query(statement);
  }
  save('roles-result.json', { status: 'PASS', sourceSystemIdentifier: kit.sourceSystemIdentifier,
    targetSystemIdentifier: id, distinctCluster: true, targetDatabaseDidNotExist: true,
    roleMapping: 'Exact validated frozen application role attributes; passwords from private checkpoint. Bootstrap postgres retained.',
    rolePasswordsIncludedInReport: false });
}

async function assertGlobalPublicDefaults(admin) {
  const rows = (await admin.query(`SELECT pg_get_userbyid(d.defaclrole) AS role,
    CASE WHEN d.defaclnamespace=0 THEN '<global>' ELSE n.nspname END AS schema,
    d.defaclobjtype,CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END AS grantee,
    pg_get_userbyid(a.grantor) AS grantor,a.privilege_type,a.is_grantable
    FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace
    LEFT JOIN LATERAL aclexplode(d.defaclacl) a ON true
    WHERE d.defaclnamespace=0 OR n.nspname='public' ORDER BY 1,2,3,4,5,6,7`)).rows;
  assert.deepEqual(rows, [], 'authenticated frozen dump has no global/public default ACL entries');
  return rows;
}

async function before() {
  const admin = pool();
  const restored = await inventory(admin, roleNames);
  compare(baseline, restored);
  await assertGlobalPublicDefaults(admin);
  const readOnly = await preflight(admin, options);
  assert.equal(readOnly.status, 'PASS');
  const runtime = pool('edutrack_local_runtime', kit.database, 'runtime_password');
  const snapshot = pool('edutrack_local_snapshot', kit.database, 'snapshot_password');
  const identities = await Promise.all([identity(admin), identity(runtime), identity(snapshot)]);
  assert.equal(identities[1].inherit, false);
  assert.equal(identities[2].inherit, false);
  const database = (await admin.query(`SELECT datname,pg_get_userbyid(datdba) AS owner,datacl::text
    FROM pg_database WHERE datname=current_database()`)).rows[0];
  const frozenDatabase = JSON.parse(fs.readFileSync('/run/task/database-acl-from-backup.json'));
  assert.equal(database.owner, frozenDatabase.owner);
  const aclQuery = expression => `SELECT CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END AS grantee,
    pg_get_userbyid(a.grantor) AS grantor,a.privilege_type,a.is_grantable
    FROM pg_database d CROSS JOIN LATERAL aclexplode(${expression}) a WHERE d.datname=current_database()
    ORDER BY 1,2,3,4`;
  const defaults = (await admin.query(aclQuery("acldefault('d',d.datdba)"))).rows;
  const expected = new Map(defaults.map(row => [row.grantee + ':' + row.privilege_type, row]));
  for (const command of frozenDatabase.commands) {
    for (const privilege of command.privileges) {
      const key = command.grantee + ':' + privilege;
      if (command.action === 'REVOKE') expected.delete(key);
      else expected.set(key, { grantee: command.grantee, grantor: frozenDatabase.owner,
        privilege_type: privilege, is_grantable: false });
    }
  }
  const sorted = rows => rows.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b), 'en'));
  const actualAcl = (await admin.query(aclQuery("COALESCE(d.datacl,acldefault('d',d.datdba))"))).rows;
  assert.deepEqual(sorted(actualAcl), sorted([...expected.values()]));
  save('restored-inventory.json', restored);
  save('preflight-before.json', { status: 'PASS', canonical: readOnly, identities, database,
    databaseAcl: actualAcl, databaseAclSource: frozenDatabase, globalAndPublicDefaultAcl: [],
    catalogPartsMatched: Object.keys(baseline), tables: restored.data.length,
    baselineSha256: kit.files['frozen-catalog-data.json'].sha256,
    normalization: 'Only the two previously reviewed PG14 questions.chk_question_type deparse forms.' });
}

async function mutation() {
  const admin = pool();
  const runtime = pool('edutrack_local_runtime', kit.database, 'runtime_password');
  const snapshot = pool('edutrack_local_snapshot', kit.database, 'snapshot_password');
  const records = [], http = [];
  const record = (id, detail = {}) => records.push({ id, result: 'PASS', ...detail });
  const base = 'http://frontend:8080';
  // The client deadline covers both headers and body consumption.
  async function request(route, { method = 'GET', body, token, status = 200 } = {}) {
    const response = await fetch(base + '/api/v1' + route, { method, redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: { ...(token ? { authorization: 'Bearer ' + token } : {}),
        ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}) });
    const json = await response.json();
    http.push({ method, path: route, expected: status, actual: response.status,
      requestId: response.headers.get('x-request-id') });
    assert.equal(response.status, status, route);
    return json;
  }
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try {
      const response = await fetch(base + '/health', { signal: AbortSignal.timeout(2000) });
      const body = await response.json();
      if (response.status === 200 && body.status === 'OK') { ready = true; break; }
    } catch { /* bounded wait for the isolated app */ }
    await new Promise(r => setTimeout(r, 500));
  }
  assert.ok(ready, 'isolated gateway and DB health');
  const html = await (await fetch(base + '/login', { signal: AbortSignal.timeout(5000) })).text();
  assert.match(html, /<div id="root">/);
  record('gateway_health_and_spa');
  const fixture = require('/run/task/fixture.cjs').buildFixture(kit.media.url, 120);
  const actors = {};
  for (const [alias, email] of [['student', 's5.demo.active@example.test'],
    ['owner', 's5.demo.instructor@example.test'], ['foreign', 's7.local.other-instructor@example.test']]) {
    const result = await request('/auth/login', { method: 'POST', body: { email, password: secret('demo_password') } });
    actors[alias] = { token: result.accessToken, id: result.user.id, role: result.user.role };
  }
  assert.equal(actors.student.role, 'student');
  assert.equal(actors.owner.role, 'instructor');
  const course = fixture.courseId, lesson = fixture.videoLessonId;
  const detail = await request('/courses/' + course, { token: actors.student.token });
  assert.equal(detail.isEnrolled, true);
  const courseBefore = (await admin.query('SELECT to_jsonb(c)::text AS row FROM courses c WHERE id=$1', [course])).rows[0];
  record('real_login_role_and_fixture', { courseId: course, lessonId: lesson,
    actors: Object.fromEntries(Object.entries(actors).map(([k, v]) => [k, { id: v.id, role: v.role }])) });

  const day = '2026-12-02';
  assert.equal((await admin.query('SELECT count(*)::int AS n FROM analytics_snapshots WHERE course_id=$1', [course])).rows[0].n, 0);
  const concurrent = await Promise.all([captureDailySnapshot(snapshot, course, day), captureDailySnapshot(snapshot, course, day)]);
  assert.equal(concurrent.filter(x => x.created).length, 1);
  assert.ok(concurrent.every(x => x.items.length === 6));
  assert.deepEqual(concurrent[0].items, concurrent[1].items);
  const frozenRows = async () => (await admin.query(`SELECT id::text,course_id::text,metric_type,
    metric_value::text,period_start::text,period_end::text,created_at::text
    FROM analytics_snapshots WHERE course_id=$1 ORDER BY metric_type`, [course])).rows;
  const frozen = await frozenRows();
  record('snapshot_concurrent_capture', { created: 1, reused: 1, rows: 6, frozenRowsSha256: hash(frozen) });

  const analyticsBefore = await request('/courses/' + course + '/analytics', { token: actors.owner.token });
  const sessionId = randomUUID(), watchRoute = '/lessons/' + lesson + '/watch-sessions';
  const started = await request(watchRoute, { method: 'POST', body: { sessionId }, token: actors.student.token });
  assert.equal(started.sessionWatchSeconds, 0);
  await new Promise(r => setTimeout(r, 1200));
  const counter = { sessionWatchSeconds: 1, currentTime: 1, ended: true };
  const updated = await request(watchRoute + '/' + sessionId, { method: 'PUT', body: counter, token: actors.student.token });
  assert.equal(updated.sessionWatchSeconds, 1);
  assert.equal(updated.maxPosition, 1);
  const watchRows = async () => (await admin.query(`SELECT id::text,student_id::text,video_id::text,
    started_at::text,tracking_started_at::text,session_watch_seconds::text,max_position,ended_at::text
    FROM watch_sessions WHERE id=$1`, [sessionId])).rows;
  const watchFrozen = await watchRows();
  const repeated = await request(watchRoute + '/' + sessionId, { method: 'PUT', body: counter, token: actors.student.token });
  assert.deepEqual(repeated, updated);
  assert.deepEqual(await watchRows(), watchFrozen);
  await request(watchRoute + '/' + sessionId, { method: 'PUT', body: counter, status: 401 });
  await request(watchRoute + '/' + sessionId, { method: 'PUT', body: counter, token: actors.owner.token, status: 403 });
  await request(watchRoute + '/' + sessionId, { method: 'PUT',
    body: { ...counter, sessionWatchSeconds: 100000000 }, token: actors.student.token, status: 400 });
  assert.deepEqual(await watchRows(), watchFrozen);
  const analyticsAfter = await request('/courses/' + course + '/analytics', { token: actors.owner.token });
  assert.equal((analyticsAfter.totalWatchTime || 0) - (analyticsBefore.totalWatchTime || 0), 1);
  record('watch_start_update_retry_access', { sessionId, seconds: 1, retryDidNotDoubleCount: true,
    deniedStatuses: [401, 403, 400], protectedRowUnchanged: true });

  const {verifyAuditDelta} = require('/kit/audit-ledger.cjs');
  const auditRows = async () => (await admin.query('SELECT * FROM audit_logs ORDER BY created_at,id')).rows;
  const auditsBefore = await auditRows();
  await request('/courses/' + course, { method: 'PATCH', body: { status: 'draft' }, token: actors.owner.token });
  await request('/courses/' + course, { method: 'PATCH', body: { status: 'published' }, token: actors.owner.token });
  const auditsAfter = await auditRows();
  const audits = verifyAuditDelta(auditsBefore, auditsAfter, {courseId: course, actorId: actors.owner.id});
  await request('/courses/' + course, { method: 'PATCH', body: { status: 'draft' }, token: actors.foreign.token, status: 403 });
  assert.deepEqual((await admin.query('SELECT to_jsonb(c)::text AS row FROM courses c WHERE id=$1', [course])).rows[0], courseBefore);
  assert.deepEqual(await auditRows(), auditsAfter, 'foreign mutation must not append or alter audit history');
  record('audit_transition_actor_and_ownership', { actions: audits.map(x => x.action), actorMatchesJwt: true,
    foreignDenied: 403, courseRestoredToOriginalRow: true });

  const retry = await captureDailySnapshot(snapshot, course, day);
  assert.equal(retry.created, false);
  assert.deepEqual(await frozenRows(), frozen);
  record('snapshot_frozen_after_live_changes', { retryCreated: false, idValueCreatedAtPreserved: true, rows: 6 });

  const refusals = [];
  for (const [db, role, sql] of [
    [runtime, 'runtime', "UPDATE audit_logs SET action='probe' WHERE false"],
    [runtime, 'runtime', 'DELETE FROM audit_logs WHERE false'],
    [runtime, 'runtime', 'TRUNCATE audit_logs'],
    [snapshot, 'snapshot', 'UPDATE analytics_snapshots SET metric_value=0 WHERE false'],
    [snapshot, 'snapshot', 'DELETE FROM analytics_snapshots WHERE false'],
    [snapshot, 'snapshot', 'TRUNCATE analytics_snapshots'],
    [snapshot, 'snapshot', "UPDATE courses SET title='probe' WHERE false"],
    [runtime, 'runtime', 'SET ROLE edutrack_local_snapshot'],
    [snapshot, 'snapshot', 'SET ROLE postgres'],
  ]) {
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      await assert.rejects(client.query(sql), e => e.code === '42501');
      refusals.push({ role, statement: sql, sqlstate: '42501' });
    } finally { await client.query('ROLLBACK'); client.release(); }
  }
  const lockClient = await snapshot.connect();
  try {
    await lockClient.query('BEGIN');
    const locked = await lockClient.query('UPDATE courses SET id=id WHERE id=$1', [course]);
    assert.equal(locked.rowCount, 1);
  } finally { await lockClient.query('ROLLBACK'); lockClient.release(); }
  record('negative_permissions_and_id_locking', { refusals, snapshotUpdateIdOnlyRolledBack: true });

  const final = await inventory(admin, roleNames);
  compare(baseline, final, true);
  await assertGlobalPublicDefaults(admin);
  const expectedIncrements = { analytics_snapshots: 6, audit_logs: 2, watch_sessions: 1 };
  const ledger = [];
  for (const before of baseline.data) {
    const after = final.data.find(x => x.table === before.table);
    if (Object.hasOwn(expectedIncrements, before.table)) {
      assert.equal(after.count, before.count + expectedIncrements[before.table]);
      ledger.push({ table: before.table, beforeCount: before.count, afterCount: after.count,
        expectedIncrement: expectedIncrements[before.table], beforeSha256: before.sha256, afterSha256: after.sha256 });
    } else assert.deepEqual(after, before, before.table + ' must remain byte-hash equivalent');
  }
  const afterPreflight = await preflight(admin, options);
  assert.equal(afterPreflight.status, 'PASS');
  record('final_catalog_and_data_ledger', { changedTables: Object.keys(expectedIncrements),
    other13TableHashesUnchanged: true, catalogAndRolesUnchanged: true, preflight: 'PASS' });
  const health = await fetch(base + '/health', { signal: AbortSignal.timeout(5000) });
  assert.equal(health.status, 200);
  save('post-mutation-inventory.json', final);
  save('preflight-after.json', afterPreflight);
  save('mutation-result.json', { status: 'PASS', records, http, ledger,
    sourceApplicationSha: kit.applicationSha, backendNode: process.version,
    snapshotDay: day, credentialsExported: false, releaseAcceptance: false,
    scope: 'RESTORED_FROZEN_RELEASE_DATASET_ONLY_NOT_ACCEPTED_ABCD_NOT_FULL_AC_NOT_NFR' });
}

(async () => {
  try {
    const mode = process.argv[2];
    if (mode === 'roles') await roles();
    else if (mode === 'before') await before();
    else if (mode === 'mutation') await mutation();
    else throw new Error('UNKNOWN_MODE');
    console.log(JSON.stringify({ status: 'PASS', mode }));
  } catch (error) {
    fs.writeFileSync('/run/task/verifier-private-' + process.argv[2] + '.json',
      JSON.stringify({ name: error.name, code: error.code, message: error.message, stack: error.stack }, null, 2),
      { flag: 'wx', mode: 0o600 });
    console.error(JSON.stringify({ status: 'FAIL', mode: process.argv[2], privateDetailsRetained: true }));
    process.exitCode = 1;
  } finally { await Promise.all(pools.map(p => p.end())); }
})();
