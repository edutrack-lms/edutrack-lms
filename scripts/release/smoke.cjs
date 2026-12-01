'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  fail,
  formatCliError,
  assertOutsideRepository,
} = require('./lib/release-common.cjs');

const REPO_ROOT = path.resolve(__dirname, '../..');

function parseArgs(argv) {
  const opts = {
    timeoutMs: 10000,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) fail('SMOKE_MISSING_ARG_VALUE', arg);
      i += 1;
      return argv[i];
    };
    if (arg === '--base-url') opts.baseUrl = next();
    else if (arg === '--output') opts.output = next();
    else if (arg === '--timeout-ms') opts.timeoutMs = Number(next());
    else fail('SMOKE_UNKNOWN_ARG', arg);
  }
  return opts;
}

function sanitizeOrigin(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || ''));
  } catch {
    fail('SMOKE_INVALID_BASE_URL');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    fail('SMOKE_INVALID_BASE_URL_PROTOCOL');
  }
  return parsed.origin;
}

async function fetchWithTimeout(fetchImpl, url, timeoutMs, bodyMethod = 'text') {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`SMOKE_TIMEOUT: response body did not complete within ${timeoutMs}ms`);
      err.code = 'SMOKE_TIMEOUT';
      reject(err);
      controller.abort();
    }, timeoutMs);
  });
  try {
    return await Promise.race([
      (async () => {
        const res = await fetchImpl(url, {
          redirect: 'manual',
          signal: controller.signal,
        });
        const body = await res[bodyMethod]();
        return { res, body };
      })(),
      deadline,
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Executes minimal post-deploy origin/gateway health and API connectivity checks.
 * Scope is strictly POST_DEPLOY_HEALTH_AND_ORIGIN_SMOKE_NOT_FULL_AC.
 */
async function runSmokeChecks({ baseUrl, timeoutMs = 10000, fetchImpl = fetch } = {}) {
  const origin = sanitizeOrigin(baseUrl);
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    fail('SMOKE_INVALID_TIMEOUT');
  }

  const checks = [];

  // 1. /health -> Nginx dynamic proxy -> Backend -> DB SELECT 1
  {
    const { res, body: bodyText } = await fetchWithTimeout(fetchImpl, `${origin}/health`, timeoutMs);
    let json = null;
    try {
      json = JSON.parse(bodyText);
    } catch {
      json = null;
    }
    const ok = res.status === 200 && json?.status === 'OK';
    checks.push({
      name: 'health_gateway_db',
      path: '/health',
      status: res.status,
      ok,
      detail: ok ? 'status=OK' : `unexpected status=${res.status}`,
    });
  }

  // 2. / -> SPA root HTML
  {
    const { res, body: bodyText } = await fetchWithTimeout(fetchImpl, `${origin}/`, timeoutMs);
    const contentType = String(res.headers.get('content-type') || '').toLowerCase();
    const ok =
      res.status === 200 &&
      contentType.includes('text/html') &&
      /<html|<div\s+id=["']root["']/i.test(bodyText);
    checks.push({
      name: 'frontend_root_html',
      path: '/',
      status: res.status,
      ok,
      detail: ok ? 'text/html delivered' : `unexpected status=${res.status} type=${contentType}`,
    });
  }

  // 3. /fixtures/lesson-120s.mp4 -> Must NOT serve test video asset in release artifact
  {
    const { res } = await fetchWithTimeout(fetchImpl, `${origin}/fixtures/lesson-120s.mp4`, timeoutMs, 'arrayBuffer');
    const contentType = String(res.headers.get('content-type') || '').toLowerCase();
    const ok = !contentType.includes('video/mp4') && res.status !== 200;
    checks.push({
      name: 'no_test_fixture_video',
      path: '/fixtures/lesson-120s.mp4',
      status: res.status,
      ok,
      detail: ok ? 'fixture asset excluded' : `unexpected asset response status=${res.status} type=${contentType}`,
    });
  }

  // 4. /api/v1/courses -> JSON list via Nginx /api/ dynamic proxy
  {
    const { res, body: bodyText } = await fetchWithTimeout(fetchImpl, `${origin}/api/v1/courses`, timeoutMs);
    const contentType = String(res.headers.get('content-type') || '').toLowerCase();
    let json = null;
    try {
      json = JSON.parse(bodyText);
    } catch {
      json = null;
    }
    const ok = res.status === 200 && contentType.includes('application/json') && Array.isArray(json?.items);
    checks.push({
      name: 'api_courses_proxy',
      path: '/api/v1/courses',
      status: res.status,
      ok,
      detail: ok ? `items=${json.items.length}` : `unexpected status=${res.status}`,
    });
  }

  // 5. /api/v1/auth/me without token -> Must fail closed with 401
  {
    const { res } = await fetchWithTimeout(fetchImpl, `${origin}/api/v1/auth/me`, timeoutMs, 'arrayBuffer');
    const ok = res.status === 401;
    checks.push({
      name: 'auth_me_fail_closed',
      path: '/api/v1/auth/me',
      status: res.status,
      ok,
      detail: ok ? '401 unauthenticated' : `unexpected status=${res.status}`,
    });
  }

  const passed = checks.every(c => c.ok);
  const report = {
    version: 1,
    kind: 'EDUTRACK_S8_POST_DEPLOY_SMOKE',
    scope: 'POST_DEPLOY_HEALTH_AND_ORIGIN_SMOKE_NOT_FULL_AC',
    passed,
    checkedAtUtc: new Date().toISOString(),
    baseUrl: origin,
    checks,
  };

  return report;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const report = await runSmokeChecks({
    baseUrl: opts.baseUrl,
    timeoutMs: opts.timeoutMs,
  });

  if (opts.output) {
    const outPath = assertOutsideRepository(opts.output, REPO_ROOT, 'SMOKE_OUTPUT');
    fs.mkdirSync(path.dirname(outPath), { recursive: true, mode: 0o700 });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
  }

  console.log(JSON.stringify(report));
  if (!report.passed) {
    const failedNames = report.checks.filter(c => !c.ok).map(c => c.name).join(',');
    fail('SMOKE_CHECKS_FAILED', failedNames);
  }
}

if (require.main === module) {
  main().catch(err => {
    console.error(formatCliError(err, 'SMOKE_FAILED'));
    process.exitCode = 1;
  });
}

module.exports = { parseArgs, runSmokeChecks };
