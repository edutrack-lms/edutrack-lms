'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { Pool } = require('/app/backend/node_modules/pg');
const { collectDefaultAcl } = require('/run/postcheck/default-acl.cjs');
const { inventory } = require('/kit/inventory.cjs');
const expected = JSON.parse(fs.readFileSync('/run/postcheck/default-acl-expected.json'));
assert.equal(expected.status, 'AUTHENTICATED_DUMP_HAS_NO_DEFAULT_ACL_ENTRIES');
assert.deepEqual(expected.expectedRows, []);
const pool = new Pool({ host: 'database', port: 5432, database: 'edutrack_s7_local_test',
  user: 'postgres', password: fs.readFileSync('/kit/config/database_password', 'utf8').trim(),
  options: '-c search_path=public -c timezone=UTC', max: 2,
  connectionTimeoutMillis: 10000, statement_timeout: 15000 });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const startedAt = new Date().toISOString();
const save = (name, value) => fs.writeFileSync('/run/postcheck/' + name,
  JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
const legacySql = `SELECT pg_get_userbyid(d.defaclrole) AS role,d.defaclobjtype,d.defaclacl::text
  FROM pg_default_acl d JOIN pg_namespace n ON n.oid=d.defaclnamespace
  WHERE n.nspname=current_schema() ORDER BY 1,2,3`;

(async () => {
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const identity = (await client.query(`SELECT current_database() AS database,current_user AS role,
      current_schema() AS schema,to_json(current_schemas(false)) AS effective_schemas,
      current_setting('transaction_read_only') AS read_only,
      system_identifier::text AS system_identifier FROM pg_control_system()`)).rows[0];
    assert.equal(identity.database, 'edutrack_s7_local_test');
    assert.equal(identity.schema, 'public');
    assert.deepEqual(identity.effective_schemas, ['public']);
    assert.equal(identity.read_only, 'on');
    const timedRoles = JSON.parse(fs.readFileSync('/run/postcheck/timed-roles-result.json'));
    assert.equal(identity.system_identifier, timedRoles.targetSystemIdentifier,
      'same retained recovery cluster, not demo source');
    const before = await collectDefaultAcl(client);
    assert.deepEqual(before, expected.expectedRows, 'global/public defaults versus authenticated dump');
    await client.query('ROLLBACK');
    const controlCases = [
      { id: 'global_grant', statements: ['ALTER DEFAULT PRIVILEGES FOR ROLE postgres GRANT SELECT ON TABLES TO edutrack_local_runtime'],
        match: r => r.scope === 'GLOBAL' && r.namespace_zero && r.schema === null &&
          r.owner_role === 'postgres' && r.object_type === 'r' && r.grantee === 'edutrack_local_runtime' &&
          r.grantor === 'postgres' && r.privilege_type === 'SELECT' && r.is_grantable === false,
        legacyMisses: true },
      { id: 'public_schema_grant', statements: ['ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT ON TABLES TO PUBLIC'],
        match: r => r.scope === 'SCHEMA' && !r.namespace_zero && r.schema === 'public' &&
          r.owner_role === 'postgres' && r.object_type === 'r' && r.grantee === 'PUBLIC' &&
          r.grantor === 'postgres' && r.privilege_type === 'SELECT' && r.is_grantable === false },
      { id: 'global_grant_option', statements: ['ALTER DEFAULT PRIVILEGES FOR ROLE postgres GRANT SELECT ON TABLES TO edutrack_local_runtime WITH GRANT OPTION'],
        match: r => r.scope === 'GLOBAL' && r.grantee === 'edutrack_local_runtime' &&
          r.privilege_type === 'SELECT' && r.is_grantable === true,
        legacyMisses: true },
      { id: 'global_empty_override', statements: [
          'ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE ALL ON FUNCTIONS FROM PUBLIC',
          'ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE ALL ON FUNCTIONS FROM postgres'],
        match: r => r.scope === 'GLOBAL' && r.object_type === 'f' && r.acl_empty && r.grantee === null &&
          r.grantor === null && r.privilege_type === null && r.is_grantable === null,
        legacyMisses: true },
    ];
    const controls = [];
    for (const item of controlCases) {
      await client.query('BEGIN');
      try {
        for (const statement of item.statements) await client.query(statement);
        const observed = await collectDefaultAcl(client);
        assert.notDeepEqual(observed, expected.expectedRows, 'drift must differ from frozen expected');
        assert.ok(observed.some(item.match), item.id + ': required fields/row observed');
        const legacy = (await client.query(legacySql)).rows;
        if (item.legacyMisses) assert.deepEqual(legacy, []);
        controls.push({ id: item.id, status: 'PASS', driftDetected: true, observed,
          legacyRowCount: legacy.length, statements: item.statements,
          intendedPersistence: 'ROLLBACK_ONLY_NEW_RECOVERY_TARGET' });
      } finally { await client.query('ROLLBACK'); }
      assert.deepEqual(await collectDefaultAcl(client), before, 'control rollback restores defaults');
    }
    await client.query('BEGIN READ ONLY');
    const after = await collectDefaultAcl(client);
    assert.deepEqual(after, before);
    await client.query('ROLLBACK');
    client.release(); client = undefined;
    const finalInventory = await inventory(pool, ['edutrack_local_runtime', 'edutrack_local_snapshot', 'postgres']);
    const timedFinalInventory = JSON.parse(fs.readFileSync('/run/postcheck/timed-post-mutation-inventory.json'));
    assert.deepEqual(finalInventory, timedFinalInventory, 'all 16 table hashes and old catalog parts unchanged by rollback controls');
    save('default-acl-result.json', { status: 'PASS', scope: 'POST_EXECUTION_GLOBAL_AND_PUBLIC_DEFAULT_ACL_ONLY',
      startedAt, completedAt: new Date().toISOString(), identity, before, after,
      expectedSource: expected, controls, allControlTransactionsRolledBack: true,
      sixteenTableAndCatalogInventoryUnchanged: true,
      querySha256: sha(fs.readFileSync('/run/postcheck/default-acl.cjs')),
      runnerSha256: sha(fs.readFileSync(__filename)),
      includedInOriginalRto: false, originalExecutionSourceChanged: false,
      newRecoveryOrAcceptedReplayPerformed: false });
    console.log(JSON.stringify({ status: 'PASS', controls: controls.length, globalAndPublicDefaults: before.length,
      rolledBack: true, originalRtoExtended: false }));
  } catch (error) {
    save('default-acl-private-error.json', { name: error.name, code: error.code,
      message: error.message, stack: error.stack });
    console.error(JSON.stringify({ status: 'FAIL', detailsKeptPrivate: true }));
    process.exitCode = 1;
  } finally {
    if (client) { await client.query('ROLLBACK').catch(() => {}); client.release(); }
    await pool.end();
  }
})();
