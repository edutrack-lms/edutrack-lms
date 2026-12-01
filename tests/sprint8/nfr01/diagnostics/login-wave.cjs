'use strict';

// A separate read-only diagnostic series; never feed its reports into the official aggregator.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

async function main() {
  const [sourceRoot, fixtureFile, sutFile, output, execute, ...extra] = process.argv.slice(2);
  if (extra.length || execute !== '--execute' || !path.isAbsolute(sourceRoot || '')) throw Error('DIAGNOSTIC_USAGE');
  const { source, privatePath } = require(path.join(sourceRoot, 'tests/sprint8/nfr01/source.cjs'));
  const { buildPlan, requestFor, CONCURRENCY } = require(path.join(sourceRoot, 'tests/sprint8/nfr01/plan.cjs'));
  const { runWaves, evaluate } = require(path.join(sourceRoot, 'tests/sprint8/nfr01/engine.cjs'));
  const fixture = JSON.parse(fs.readFileSync(privatePath(fixtureFile, { existing: true })));
  const sut = JSON.parse(fs.readFileSync(privatePath(sutFile, { existing: true })));
  const src = source(), plan = buildPlan();
  if (process.platform !== 'linux' || !process.version.startsWith('v22.') || !sut.postgres.startsWith('PostgreSQL 14.') ||
      src.runtimeDirty || src.toolingUncommitted || src.checkoutSha !== sut.source.checkoutSha ||
      src.runtimeSha256 !== sut.source.runtimeSha256 || src.runtimeSha256 !== fixture.nfr01?.source.runtimeSha256 ||
      fixture.fingerprint !== plan.fingerprint || fixture.schema !== sut.schema || sut.profile !== 'login') throw Error('DIAGNOSTIC_BINDING');
  const target = privatePath(output);
  fs.mkdirSync(target, { mode: 0o700 });
  const samplesFile = path.join(target, 'samples.jsonl'), fd = fs.openSync(samplesFile, 'wx', 0o600);
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  try {
    const requests = plan.matrix[0].map((row, index) => ({ ...requestFor('login', row, 0, index, fixture.accounts), expectedUserId: row.studentId }));
    if (requests.length !== 500 || new Set(requests.map(r => r.expectedUserId)).size !== 500) throw Error('DIAGNOSTIC_DISTINCT_USERS');
    const startedAt = new Date().toISOString();
    const capture = await runWaves({ baseUrl: sut.baseUrl, requestsByWave: [requests], concurrency: CONCURRENCY, timeoutMs: 30000,
      validate: (body, req) => body?.user?.id === req.expectedUserId && typeof body.accessToken === 'string' && typeof body.refreshToken === 'string',
      onSample: sample => fs.writeSync(fd, JSON.stringify({ ...sample, phase: 'diagnostic_single_wave' }) + '\n') });
    const metrics = evaluate(capture.samples, capture.waves, CONCURRENCY);
    const report = { kind: 'NFR01_LOGIN_THREADPOOL_DIAGNOSTIC_V1', profile: 'login', startedAt, completedAt: new Date().toISOString(),
      source: src, diagnosticRunnerSha256: hash(fs.readFileSync(__filename)), fixtureFingerprint: fixture.fingerprint,
      protocol: { concurrency: 500, distinctUsers: 500, timeoutMs: 30000, warmupWaves: 0, measuredWaves: 1,
        p95LimitMs: 500, bcryptCost: 12, scope: 'SAME_FROZEN_READ_ONLY_FIXTURE_DIAGNOSTIC_NOT_20_WAVES_3_REPLICAS',
        reuse: 'Explicit sequential read-only comparison; prior consumed markers and old evidence remain unchanged' },
      metrics, generator: capture.generator, waveCoverage: capture.waves, captureStartedAt: capture.captureStartedAt,
      connectionSetupMs: capture.connectionSetupMs, result: metrics.result, samplesSha256: hash(fs.readFileSync(samplesFile)),
      fullNfr01Accepted: false, environmentReview: 'PENDING_PEER' };
    fs.writeFileSync(path.join(target, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    console.log(JSON.stringify({ result: report.result, metrics }));
    if (report.result !== 'METRICS_PASS_PENDING_ENVIRONMENT_REVIEW') process.exitCode = 2;
  } finally { fs.closeSync(fd); }
}
main().catch(() => { console.error('LOGIN_DIAGNOSTIC_REFUSED (private details omitted)'); process.exitCode = 1; });
