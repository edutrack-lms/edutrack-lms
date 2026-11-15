// Supplemental technical QA on an explicitly selected synthetic local fixture.
// No production .env, credentials or JWTs are written to the evidence report.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { randomBytes, createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { localTestUrl } = require('./lib/local-test-url.cjs');
const { assertSafeDto, verifyProductSnapshot } = require('./lib/sprint7-probe-validation.cjs');
async function main() {
  const [fixtureFile, productDirectory, outputFile] = process.argv.slice(2);
  const root = path.resolve(__dirname, '..');
  // Verify trusted source bytes before reading private inputs, loading product
  // modules, opening pools, or inserting the synthetic admin fixture.
  const provenance = verifyProductSnapshot(productDirectory);
  const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const checkout = { checkoutBranch: git(['branch', '--show-current']),
    checkoutSha: git(['rev-parse', 'HEAD']), checkoutDirty: Boolean(git(['status', '--porcelain'])) };
  const file = fs.realpathSync(fixtureFile), product = fs.realpathSync(productDirectory);
  assert.ok(!file.startsWith(root + path.sep) && !(fs.statSync(file).mode & 0o077));
  const cfg = JSON.parse(fs.readFileSync(file));
  const ownerUrl = localTestUrl(cfg.databaseUrl), runtimeUrl = localTestUrl(cfg.connections.runtime);
  assert.equal(runtimeUrl.host, ownerUrl.host); assert.equal(runtimeUrl.pathname, ownerUrl.pathname);
  assert.match(cfg.schema, /^s7_tu_[a-z0-9_]{1,25}$/);
  const { Pool } = require(path.join(root, 'backend/node_modules/pg'));
  const owner = new Pool({ connectionString: ownerUrl.toString(), options: cfg.pgOptions, max: 1 });
  const runtime = new Pool({ connectionString: runtimeUrl.toString(), options: cfg.pgOptions, max: 5 });
  const { createApp } = require(path.join(product, 'backend/index.js'));
  const { createTokenService } = require(path.join(product, 'backend/services/token.service.js'));
  const jwt = require(path.join(root, 'backend/node_modules/jsonwebtoken'));
  const secret = randomBytes(32).toString('hex');
  const tokenService = createTokenService({ accessSecret: secret, refreshSecret: randomBytes(32).toString('hex') });
  const teachers = cfg.accounts.filter(a => a.role === 'instructor');
  const actors = { owner: teachers[0], other: teachers[1], student: cfg.accounts.find(a => a.role === 'student') };
  // Admin is a synthetic fixture identity; scoped test-only setup, never app DB.
  let server;
  const checks = [], plans = [];
  const q = s => '"' + s.replaceAll('"', '""') + '"';
  async function inventory() {
    const client = await owner.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const tables = (await client.query('SELECT tablename FROM pg_tables WHERE schemaname=$1 ORDER BY tablename', [cfg.schema])).rows;
      const result = [];
      for (const { tablename } of tables) {
        const rows = (await client.query(`SELECT to_jsonb(t)::text AS data FROM ${q(cfg.schema)}.${q(tablename)} t ORDER BY to_jsonb(t)::text`)).rows;
        result.push({ table: tablename, count: rows.length, sha256: createHash('sha256').update(JSON.stringify(rows)).digest('hex') });
      }
      return result;
    } finally { await client.query('ROLLBACK'); client.release(); }
  }
  try {
    const identity = (await owner.query('SELECT current_database() AS database,current_schema() AS schema,version() AS version')).rows[0];
    assert.equal(identity.database, decodeURIComponent(ownerUrl.pathname.slice(1))); assert.equal(identity.schema, cfg.schema);
    const admin = (await owner.query("INSERT INTO users(name,email,password_hash,role) VALUES('QA admin','tu-resume-admin@synthetic.test','unused','admin') RETURNING id,role")).rows[0];
    actors.admin = admin;
    const before = await inventory();
    const tokens = Object.fromEntries(Object.entries(actors).map(([name, a]) => [name, tokenService.issueTokenPair(a).accessToken]));
    const expired = jwt.decode(tokens.owner); expired.exp = Math.floor(Date.now() / 1000) - 60;
    tokens.expired = jwt.sign(expired, secret, { algorithm: 'HS256' }); tokens.malformed = 'invalid';
    const course = teachers[0].courses[0].id;
    const routes = ['analytics/overview', 'analytics/videos', 'analytics/quizzes', 'risk-students'];
    async function start(enabled) {
      if (server) await new Promise(resolve => server.close(resolve));
      server = createApp({ db: runtime, tokenService, advancedAnalytics: { enabled, clock: () => new Date(cfg.asOf) } }).listen(0, '127.0.0.1');
      await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    }
    async function probe(route, actor, expected, expectedCode) {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${route}`, { headers: tokens[actor] ? { authorization: `Bearer ${tokens[actor]}` } : {} });
      const body = await response.json();
      assert.equal(response.status, expected, `${actor} ${route}`);
      if (expectedCode) assert.equal(body.code, expectedCode);
      assertSafeDto(body);
      if (expected === 200 && route !== `/courses/${course}/analytics`) assert.equal(response.headers.get('cache-control'), 'no-store');
      checks.push({ route, actor, expected, actual: response.status, code: body.code || null, status: 'PASS' });
      return body;
    }
    for (const enabled of [true, false]) {
      await start(enabled);
      for (const route of routes) {
        const url = `/courses/${course}/${route}`;
        for (const [actor, status] of [['guest',401],['expired',401],['malformed',401],['student',403],['other',403],['owner',enabled?200:503],['admin',enabled?200:503]])
          await probe(url, actor, status, status === 503 ? 'ADVANCED_ANALYTICS_DISABLED' : undefined);
      }
      await probe(`/courses/${course}/analytics`, 'owner', 200);
    }
    await start(true);
    for (const route of routes) {
      await probe(`/courses/not-a-uuid/${route}`, 'owner', 400, 'INVALID_UUID');
      for (const query of ['unknown=x', 'page=0', 'page=-1', 'page=1.5', 'page=NaN', 'page=1&page=2', 'page[]=1', 'page[x]=1', 'limit=0', 'limit=101', 'limit=2&limit=3', 'limit[x]=2', 'page=1%27%20OR%201=1'])
        await probe(`/courses/${course}/${route}?${query}`, 'owner', 400, 'INVALID_REQUEST');
    }
    for (const query of ['riskLevel=INVALID','riskLevel=ALL&riskLevel=HIGH_RISK','riskLevel[]=ALL'])
      await probe(`/courses/${course}/risk-students?${query}`, 'owner', 400, 'INVALID_REQUEST');
    for (let i = 0; i < 3; i++) {
      await probe(`/courses/${course}/risk-students`, 'owner', 200);
      await probe(`/courses/${course}/risk-students`, 'other', 403);
      await probe(`/courses/${teachers[1].courses[0].id}/risk-students`, 'other', 200);
    }
    const after = await inventory(); assert.deepEqual(after, before);
    const advanced = require(path.join(product, 'backend/services/advanced-analytics.service.js'));
    const risk = require(path.join(product, 'backend/services/risk-students.service.js'));
    const indexes = (await owner.query('SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname=$1 ORDER BY tablename,indexname', [cfg.schema])).rows;
    const wrapper = { connect: async () => {
      const c = await runtime.connect();
      return { release: e => c.release(e), query: async (sql, params) => {
        const result = await c.query(sql, params);
        if (/^\s*WITH\b/i.test(sql)) {
          const plan = (await c.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ' + sql, params)).rows[0]['QUERY PLAN'];
          plans.push({ sql, plan });
        }
        return result;
      } };
    } };
    for (const [name, fn] of [['overview',advanced.overview],['videos',advanced.videos],['quizzes',advanced.quizzes],['risk',risk.riskStudents]]) {
      const begin = plans.length;
      await fn(wrapper, course, actors.owner, { clock: () => new Date(cfg.asOf) });
      for (const plan of plans.slice(begin)) plan.endpoint = name;
    }
    const report = { taskIds: ['T0','#45','#46'], ...provenance, ...checkout, uiSha: null,
      executor: 'Codex assisting Tu; not manually executed by another team member', node: process.version, database: identity.database, postgres: identity.version,
      fixtureSource: 'PR149 deterministic synthetic dataset, not Linh official expected', fingerprint: cfg.fingerprint,
      status: 'PASS', checks, readOnlyInventory: { status: 'PASS', before, after }, indexes, plans,
      limitations: ['Not complete SEC01-08 acceptance; audit/CORS baseline evidence must be mapped separately', 'EXPLAIN is single-course technical sample, not NFR05/P95', 'No full load executed', 'Synthetic admin inserted before inventory only in dedicated test fixture'] };
    fs.writeFileSync(outputFile, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
    console.log(JSON.stringify({ status: 'PASS', probes: checks.length, unchangedTables: before.length, queryPlans: plans.length }));
  } finally { if (server) await new Promise(resolve => server.close(resolve)); await runtime.end(); await owner.end(); }
}
main().catch(error => {
  const code = ['SOURCE_MISMATCH', 'FORBIDDEN_RESPONSE_FIELD'].includes(error.code) ? error.code : 'CHECK_FAILED';
  console.error(JSON.stringify({ status: 'TU_QA_FAILED', code, secretsOmitted: true }));
  process.exitCode = 1;
});
