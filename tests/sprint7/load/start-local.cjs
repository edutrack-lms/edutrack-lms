// Explicit local synthetic SUT for smoke/load preparation; no production fallback.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { readPrivate, reservePrivate } = require('../../../scripts/lib/sprint7-load-evidence.cjs');
const { localTestUrl } = require('../../../scripts/lib/local-test-url.cjs');

async function main() {
  const [input, infoOutput, poolOutput, ...extra] = process.argv.slice(2);
  assert.equal(extra.length, 0);
  const fixture = readPrivate(input);
  assert.match(fixture.schema, /^s7_tu_[a-z0-9_]{1,25}$/);
  assert.ok(Number.isFinite(Date.parse(fixture.asOf)));
  const ownerUrl = localTestUrl(fixture.databaseUrl), runtimeUrl = localTestUrl(fixture.connections.runtime);
  assert.equal(ownerUrl.host, runtimeUrl.host);
  assert.equal(ownerUrl.pathname, runtimeUrl.pathname);
  assert.equal(decodeURIComponent(runtimeUrl.username), fixture.schema + '_runtime');
  const infoFd = reservePrivate(infoOutput);
  let poolFd, db, server, timer;
  const close = async () => {
    clearInterval(timer);
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    if (db) await db.end();
    if (poolFd !== undefined) fs.closeSync(poolFd);
    fs.closeSync(infoFd);
  };
  try {
    poolFd = reservePrivate(poolOutput);
    process.env.DATABASE_URL = runtimeUrl.toString();
    process.env.DATABASE_TRANSPORT = 'tcp';
    const { Pool } = require('../../../backend/node_modules/pg');
    const { createApp } = require('../../../backend/index');
    const { createTokenService } = require('../../../backend/services/token.service');
    db = new Pool({ connectionString: runtimeUrl.toString(), max: 5, connectionTimeoutMillis: 5000,
      options: `-c search_path=${fixture.schema},public -c timezone=UTC -c statement_timeout=30000` });
    const identity = (await db.query('SELECT current_database() AS database,current_schema() AS schema,current_user AS role')).rows[0];
    assert.equal(identity.database, decodeURIComponent(runtimeUrl.pathname.slice(1)));
    assert.equal(identity.schema, fixture.schema);
    assert.equal(identity.role, fixture.schema + '_runtime');
    const tokenService = createTokenService({ accessSecret: randomBytes(32).toString('hex'), refreshSecret: randomBytes(32).toString('hex') });
    server = createApp({ db, tokenService, advancedAnalytics: { enabled: true, clock: () => new Date(fixture.asOf) } }).listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    const sample = () => fs.writeSync(poolFd, JSON.stringify({ capturedAt: new Date().toISOString(),
      totalCount: db.totalCount, idleCount: db.idleCount, waitingCount: db.waitingCount, poolMax: 5 }) + '\n');
    sample(); timer = setInterval(sample, 1000);
    const info = { pid: process.pid, baseUrl: `http://127.0.0.1:${server.address().port}`, ...identity,
      startedAt: new Date().toISOString(), fixedAsOf: fixture.asOf,
      application: { poolMax: 5, advancedAnalyticsEnabled: true, databaseTransport: 'tcp' },
      checkoutSha: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      dirty: Boolean(execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim()),
      poolSamplingIntervalMs: 1000, poolSamplingLimitation: 'Instantaneous samples can miss shorter pool queue bursts' };
    fs.writeFileSync(infoFd, JSON.stringify(info, null, 2) + '\n');
    console.log('LOCAL_SYNTHETIC_SUT_READY; metadata and pool samples private');
    await new Promise(resolve => { process.once('SIGTERM', resolve); process.once('SIGINT', resolve); });
  } finally { await close(); }
}
if (require.main === module) main().catch(() => {
  console.error('LOCAL_SYNTHETIC_SUT_FAILED; credentials and driver details omitted');
  process.exitCode = 1;
});
