'use strict';
const fs = require('fs'), path = require('path');
const { source, privatePath } = require('/measure/tests/sprint8/nfr01/source.cjs');
const { buildPlan, requestFor, hash, CONCURRENCY } = require('/measure/tests/sprint8/nfr01/plan.cjs');
const { runWaves, evaluate } = require('/measure/tests/sprint8/nfr01/engine.cjs');
(async () => {
  const [fixturePath, sutPath, output, execute] = process.argv.slice(2);
  if (execute !== '--execute' || !path.isAbsolute(output) || fs.existsSync(output)) throw Error('PROBE_USAGE');
  const fixture = JSON.parse(fs.readFileSync(privatePath(fixturePath, { existing: true })));
  const sut = JSON.parse(fs.readFileSync(privatePath(sutPath, { existing: true })));
  const src = source(), plan = buildPlan();
  if (src.runtimeDirty || src.toolingUncommitted || src.checkoutSha !== sut.source.checkoutSha || src.runtimeSha256 !== sut.source.runtimeSha256 || fixture.fingerprint !== plan.fingerprint || fixture.schema !== sut.schema || sut.profile !== 'login' || process.platform !== 'linux' || !process.version.startsWith('v22.') || !sut.postgres.startsWith('PostgreSQL 14.')) throw Error('PROBE_BINDING');
  fs.writeFileSync(privatePath(fixturePath + '.nfr01-consumed'), JSON.stringify({ purpose: 'AUTH_SINGLE_WAVE_QUALIFICATION', at: new Date().toISOString() }), { flag: 'wx', mode: 0o600 });
  fs.mkdirSync(output, { mode: 0o700 });
  const startedAt = new Date().toISOString();
  const requests = plan.matrix[0].map((row, i) => ({ ...requestFor('login', row, 0, i, fixture.accounts), expectedUserId: row.studentId }));
  const file = path.join(output, 'samples.jsonl'), fd = fs.openSync(file, 'wx', 0o600);
  try {
    const capture = await runWaves({ baseUrl: sut.baseUrl, requestsByWave: [requests], concurrency: CONCURRENCY, timeoutMs: 30000,
      validate: (body, req) => body?.user?.id === req.expectedUserId && typeof body.accessToken === 'string' && typeof body.refreshToken === 'string',
      onSample: s => fs.writeSync(fd, JSON.stringify({ ...s, phase: 'single_wave_qualification' }) + '\n') });
    const metrics = evaluate(capture.samples, capture.waves, CONCURRENCY);
    const report = { kind: 'NFR01_AUTH_SINGLE_WAVE_PROBE_V1', profile: 'login', startedAt, completedAt: new Date().toISOString(),
      source: src, supplementaryProbeSha256: hash(fs.readFileSync(__filename)), sut: { node: sut.node, postgres: sut.postgres, pool: sut.pool, schema: sut.schema },
      protocol: { measuredWaves: 1, warmupWaves: 0, concurrency: 500, timeoutMs: 30000, scope: 'Qualification diagnostic; not a 20-wave/3-replica NFR-01 campaign report; product bcrypt cost unchanged' },
      metrics, generator: capture.generator, waveCoverage: capture.waves, captureStartedAt: capture.captureStartedAt, connectionSetupMs: capture.connectionSetupMs,
      result: metrics.result, samplesSha256: hash(fs.readFileSync(file)), baselineClean: null, environmentReview: 'PENDING', fullNfr01Accepted: false };
    fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    console.log(JSON.stringify({ profile: 'login', result: report.result, metrics, scope: report.protocol.scope }));
    if (report.result !== 'METRICS_PASS_PENDING_ENVIRONMENT_REVIEW') process.exitCode = 2;
  } finally { fs.closeSync(fd); }
})().catch(() => { console.error('AUTH_PROBE_REFUSED (private values omitted)'); process.exitCode = 1; });
