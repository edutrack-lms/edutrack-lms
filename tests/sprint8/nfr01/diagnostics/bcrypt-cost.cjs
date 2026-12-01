'use strict';

// Sequential cost controls on actual stored hashes; no password/hash/connection in output.
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

async function main() {
  const [sourceRoot, fixtureFile, output, ...extra] = process.argv.slice(2);
  if (extra.length || !path.isAbsolute(sourceRoot || '')) throw Error('BCRYPT_CONTROL_USAGE');
  const { source, privatePath } = require(path.join(sourceRoot, 'tests/sprint8/nfr01/source.cjs'));
  const { localTestUrl } = require(path.join(sourceRoot, 'scripts/lib/local-test-url.cjs'));
  const { buildPlan } = require(path.join(sourceRoot, 'tests/sprint8/nfr01/plan.cjs'));
  const fixture = JSON.parse(fs.readFileSync(privatePath(fixtureFile, { existing: true })));
  const src = source();
  if (src.runtimeDirty || src.checkoutSha !== fixture.nfr01?.source.checkoutSha ||
      src.runtimeSha256 !== fixture.nfr01?.source.runtimeSha256 || fixture.nfr01.profile !== 'login') throw Error('BCRYPT_CONTROL_BINDING');
  const { Pool } = require(path.join(sourceRoot, 'backend/node_modules/pg'));
  const bcrypt = require(path.join(sourceRoot, 'backend/node_modules/bcrypt'));
  const { verifyPassword } = require(path.join(sourceRoot, 'backend/services/password.service.js'));
  const plan = buildPlan(), accounts = new Map(fixture.accounts.map(a => [a.id, a]));
  const ids = plan.matrix[0].map(row => row.studentId);
  const db = new Pool({ connectionString: localTestUrl(fixture.connections.runtime).toString(), options: fixture.pgOptions, max: 1 });
  try {
    const rows = (await db.query('SELECT id,password_hash FROM users WHERE id=ANY($1::uuid[]) ORDER BY id', [ids])).rows;
    if (rows.length !== 500 || rows.some(row => bcrypt.getRounds(row.password_hash) !== 12)) throw Error('BCRYPT_COST_NOT_12');
    const samples = [];
    for (const row of rows.slice(0, 16)) {
      const cpu = process.cpuUsage(), started = performance.now();
      const ok = await verifyPassword(accounts.get(row.id).password, row.password_hash);
      if (!ok) throw Error('BCRYPT_VALID_REJECTED');
      samples.push({ elapsedMs: performance.now() - started, cpu: process.cpuUsage(cpu) });
    }
    const row = rows[0], input = accounts.get(row.id).password;
    const controls = { wrongPasswordRejected: !(await verifyPassword(input + '!wrong', row.password_hash)),
      over72BytesRejected: !(await verifyPassword('a'.repeat(73), row.password_hash)) };
    if (!Object.values(controls).every(Boolean)) throw Error('BCRYPT_NEGATIVE_CONTROL');
    const report = { kind: 'BCRYPT_COST12_SEQUENTIAL_DIAGNOSTIC', source: src, node: process.version,
      checkedStoredHashes: 500, cost: 12, uniqueStoredHashes: new Set(rows.map(r => r.password_hash)).size,
      samples, controls, scope: 'ISOLATED_PASSWORD_SERVICE_COST_NOT_HTTP_NOT_NFR_ACCEPTANCE' };
    fs.writeFileSync(privatePath(output), JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    console.log(JSON.stringify({ checkedStoredHashes: 500, cost: 12, samples: samples.length, controls }));
  } finally { await db.end(); }
}
main().catch(() => { console.error('BCRYPT_CONTROL_REFUSED (private details omitted)'); process.exitCode = 1; });
