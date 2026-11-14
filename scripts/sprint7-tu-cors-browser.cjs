// Browser-enforced CORS checks on a fresh synthetic local test schema.
// This runner never reads application .env credentials as a database fallback.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { localTestUrl } = require('./lib/local-test-url.cjs');
const root = path.resolve(__dirname, '..');

function readConfiguration(file) {
  assert.ok(typeof file === 'string' && path.isAbsolute(file), 'PRIVATE_CONFIG_REQUIRED');
  const real = fs.realpathSync(file), stat = fs.statSync(real);
  assert.ok(real !== root && !real.startsWith(root + path.sep) && stat.isFile() && !(stat.mode & 0o077), 'PRIVATE_CONFIG_REQUIRED');
  const config = JSON.parse(fs.readFileSync(real, 'utf8'));
  return { databaseUrl: localTestUrl(config.databaseUrl).toString() };
}

const listen = (server, port = 0) => new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(port, '127.0.0.1', resolve);
});
const close = server => server?.listening ? new Promise(resolve => server.close(resolve)) : Promise.resolve();

async function run(config, executable = '/usr/bin/chromium') {
  // Set the guarded URL before importing application configuration or fixtures.
  process.env.DATABASE_URL = config.databaseUrl;
  process.env.S7_TEST_DATABASE_URL = config.databaseUrl;
  process.env.DATABASE_TRANSPORT = 'tcp';
  const { openEnvironment } = require('../backend/tests/helpers/sprint7-environment');
  const { createApp } = require('../backend/index');
  const { chromium } = require('../tests/node_modules/playwright');
  let env, api, control, browser, allowedPage, deniedPage;
  const observed = [], checks = [], browserFailures = [];
  const allowedOrigin = 'http://localhost:5173';
  try {
    env = await openEnvironment();
    const course = await env.addCourse('Tu CORS synthetic fixture');
    const app = createApp({ db: env.reader, tokenService: env.tokenService,
      advancedAnalytics: { enabled: true, clock: env.clock } });
    api = http.createServer((req, res) => {
      // Authorization and response bodies are deliberately never recorded.
      observed.push({ method: req.method, origin: req.headers.origin || null,
        path: new URL(req.url, 'http://127.0.0.1').pathname });
      app(req, res);
    });
    await listen(api);
    control = http.createServer((req, res) => {
      // Positive harness control proves the negative page can reach local HTTP.
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
      res.setHeader('Access-Control-Allow-Headers', 'authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Content-Type', 'application/json');
      res.statusCode = req.method === 'OPTIONS' ? 204 : 200;
      res.end(req.method === 'OPTIONS' ? undefined : JSON.stringify({ marker: 'cors-harness-control' }));
    });
    await listen(control);
    const document = (_req, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end('<!doctype html><title>Tu local CORS probe</title>');
    };
    allowedPage = http.createServer(document);
    // Do not stop or replace a frontend already using this port.
    await listen(allowedPage, 5173);
    deniedPage = http.createServer(document);
    await listen(deniedPage);
    const deniedOrigin = `http://127.0.0.1:${deniedPage.address().port}`;
    browser = await chromium.launch({ executablePath: executable, headless: true });
    const context = await browser.newContext();
    const page = await context.newPage();
    page.on('requestfailed', request => browserFailures.push({
      origin: new URL(request.url()).origin,
      path: new URL(request.url()).pathname,
      error: request.failure()?.errorText || 'BROWSER_REQUEST_FAILED',
    }));
    // Real loopback documents preserve Chromium's local-network address space.
    // No route interception or browser security-disabling flags are used.
    const token = env.tokenService.issueTokenPair(env.instructor).accessToken;
    const base = `http://127.0.0.1:${api.address().port}/api/v1/courses/${course}`;
    const routes = ['analytics/overview', 'analytics/videos', 'analytics/quizzes', 'risk-students'];
    for (const [phase, origin, readable] of [
      ['allowed', allowedOrigin, true], ['denied', deniedOrigin, false], ['allowed-again', allowedOrigin, true],
    ]) {
      await page.goto(origin + '/__tu_cors_probe__');
      assert.equal(await page.evaluate(() => location.origin), origin);
      for (const endpoint of routes) {
        const result = await page.evaluate(async ({ url, bearer }) => {
          try {
            const response = await fetch(url, { headers: { Authorization: `Bearer ${bearer}` }, cache: 'no-store' });
            const body = await response.json();
            return { readable: true, status: response.status, courseId: body.courseId,
              cacheControl: response.headers.get('cache-control') };
          } catch (error) { return { readable: false, errorName: error.name }; }
        }, { url: base + '/' + endpoint, bearer: token });
        assert.equal(result.readable, readable, `${phase} ${endpoint}`);
        if (readable) {
          assert.equal(result.status, 200);
          assert.equal(result.courseId, course);
          assert.equal(result.cacheControl, 'no-store');
        } else assert.equal(result.errorName, 'TypeError');
        checks.push({ phase, origin, endpoint, expectedReadable: readable, actual: result, status: 'PASS' });
      }
    }
    await page.goto(deniedOrigin + '/__tu_cors_probe__');
    const controlResult = await page.evaluate(async url => {
      const response = await fetch(url, { headers: { Authorization: 'Bearer synthetic-control' } });
      return { status: response.status, body: await response.json() };
    }, `http://127.0.0.1:${control.address().port}/control`);
    assert.deepEqual(controlResult, { status: 200, body: { marker: 'cors-harness-control' } });
    assert.equal(observed.filter(r => r.origin === allowedOrigin && r.method === 'GET').length, 8);
    assert.equal(observed.filter(r => r.origin === deniedOrigin && r.method === 'GET').length, 0);
    assert.equal(observed.filter(r => r.origin === deniedOrigin && r.method === 'OPTIONS').length, 4);
    assert.ok(observed.some(r => r.origin === allowedOrigin && r.method === 'OPTIONS'));
    const sourcePaths = execFileSync('git', ['ls-files', 'backend', 'migrations'], { cwd: root, encoding: 'utf8' })
      .trim().split('\n').filter(p => !p.startsWith('backend/tests/') && /\.(js|json|sql)$/.test(p));
    sourcePaths.push(path.relative(root, __filename), 'backend/tests/helpers/sprint7-environment.js',
      'scripts/lib/local-test-url.cjs');
    return {
      recordedAt: new Date().toISOString(), executor: 'Codex assisting Tu', taskIds: ['#45', 'SEC-07'],
      checkoutSha: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
      uncommittedAtExecution: Boolean(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim()),
      node: process.version, browser: browser.version(), database: decodeURIComponent(new URL(config.databaseUrl).pathname.slice(1)),
      postgres: (await env.owner.query('SHOW server_version')).rows[0].server_version,
      schema: env.schema, fixedAsOf: env.clock().toISOString(),
      fixture: 'Fresh random schema from sprint7-environment; SELECT-only application reader; synthetic identities',
      status: 'PASS', checks, observedRequests: observed, harnessControl: { status: 'PASS', origin: deniedOrigin, readable: true },
      sourceFilesSha256: sourcePaths.map(p => ({ path: p, sha256: createHash('sha256').update(fs.readFileSync(path.join(root, p))).digest('hex') })),
      limitations: ['Local origins only; deployment-domain acceptance remains pending',
        'Temporary local HTTP origin documents; product API GET and Authorization preflight use real browser HTTP',
        'Bearer authentication; no claim of cookie-session CSRF coverage', 'Not an independent S7 KPI expected dataset'],
    };
  } catch (error) {
    error.corsDiagnostics = { observedRequests: observed, browserFailures };
    throw error;
  } finally {
    if (browser) await browser.close();
    await close(api); await close(control);
    await close(allowedPage); await close(deniedPage);
    if (env) await env.close();
  }
}

async function main() {
  const [input, output, ...extra] = process.argv.slice(2);
  assert.equal(extra.length, 0, 'INVALID_ARGUMENT');
  const config = readConfiguration(input);
  assert.ok(output && path.isAbsolute(output), 'ABSOLUTE_OUTPUT_REQUIRED');
  const fd = fs.openSync(output, 'wx', 0o600);
  try {
    const report = await run(config, process.env.S7_CHROMIUM_EXECUTABLE || '/usr/bin/chromium');
    fs.writeFileSync(fd, JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify({ status: report.status, browserChecks: report.checks.length, harnessControl: 'PASS' }));
  } catch (error) {
    fs.writeFileSync(fd, JSON.stringify({ status: 'FAILED', code: 'LOCAL_CORS_BROWSER_CHECK_FAILED', secretsOmitted: true }) + '\n');
    throw error;
  } finally { fs.closeSync(fd); }
}
if (require.main === module) main().catch(() => {
  console.error('LOCAL_CORS_BROWSER_CHECK_FAILED; private details omitted');
  process.exitCode = 1;
});
module.exports = { readConfiguration, run };
