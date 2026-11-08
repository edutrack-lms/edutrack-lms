const fs = require('node:fs');
const endpoints = ['workload','my_courses','course_progress_read','progress_write','watch_start','watch_update',
  'analytics_basic','analytics_overview','analytics_videos','analytics_quizzes','risk_students'];
const sameKeys = ['sourceSha','scriptSha256','configSha256','hardwareSha256','indexSha256','datasetFingerprint','k6Version'];
const median = values => [...values].sort((a,b)=>a-b)[1];
// k6 1.4 --summary-export uses flat legacy values; handleSummary uses .values.
const metric = (metrics,name) => metrics[name]?.values || metrics[name] || {};
const rate = (metrics,name) => metrics[name]?.values?.rate ?? metrics[name]?.value;
function compare(runs) {
  const invalid = [], failed = [];
  if (!Array.isArray(runs) || runs.length !== 6) return {status:'INVALID',reasons:['Exactly three paired 100/1000 runs required.']};
  const ref = runs[0].meta || {};
  for (const key of sameKeys) if (!ref[key] || runs.some(r => r.meta?.[key] !== ref[key])) invalid.push(`Missing/mismatched ${key}`);
  for (const pair of [1,2,3]) for (const vus of [100,1000]) {
    if (runs.filter(r => r.meta?.pair === pair && r.meta?.vus === vus).length !== 1) invalid.push(`Missing/duplicate pair ${pair}/${vus}`);
  }
  for (const r of runs) {
    const m = r.meta || {}, metrics = r.summary?.metrics || {};
    const label = `${m.pair}/${m.vus}`;
    if (m.targetType !== 'isolated_test' || m.warmupSeconds !== 60 || m.steadySeconds !== 300 || m.cooldownSeconds !== 30 ||
        m.thinkSeconds !== 3 || m.fixtureResetVerified !== true || m.monitoringValid !== true ||
        !Array.isArray(m.evidence) || !m.evidence.length) invalid.push(`${label}: configuration/reset/monitoring evidence missing`);
    if (!(metric(metrics,'s7_steady_identities').count >= m.vus)) invalid.push(`${label}: insufficient steady identities`);
    for (const endpoint of endpoints) {
      const v = metric(metrics,`s7_${endpoint}`);
      if (!Number.isFinite(v['p(95)']) || v['p(95)'] <= 0 || !(metric(metrics,`s7_samples_${endpoint}`).count > 0)) invalid.push(`${label}: missing/invalid ${endpoint}`);
    }
    for (const [name, allowed] of [['s7_failures',v=>v<0.01],['s7_checks',v=>v>=0.99]]) {
      const v = rate(metrics,name);
      if (!Number.isFinite(v) || v < 0 || v > 1) invalid.push(`${label}: missing/invalid ${name}`);
      else if (!allowed(v)) failed.push(`${label}: ${name}=${v}`);
    }
  }
  if (invalid.length) return {status:'INVALID',reasons:invalid};
  const comparison = endpoints.map(endpoint => {
    const p95 = vus => median(runs.filter(r=>r.meta.vus === vus).map(r=>metric(r.summary.metrics,`s7_${endpoint}`)['p(95)']));
    const baseline = p95(100), load = p95(1000), degradationPercent = (load/baseline-1)*100;
    // Ratio avoids a binary rounding artifact at exactly 20%.
    const pass = load < baseline*1.2;
    if (!pass) failed.push(`${endpoint}: degradation must be strictly below 20%`);
    return {endpoint,baselineP95ms:baseline,loadP95ms:load,degradationPercent,pass};
  });
  return {status:failed.length?'FAIL':'PASS',reasons:failed,comparison,
    scope:'NFR-05 HTTP constant VUs; validity depends on reviewed reset/resource evidence; not NFR-01 or browser load.'};
}
if (require.main === module) {
  try {
    const input = JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
    const result = compare(input); console.log(JSON.stringify(result,null,2));
    process.exitCode = result.status === 'PASS' ? 0 : 1;
  } catch (_) { console.error('INVALID: expected six private run envelopes {meta,summary}.'); process.exitCode=1; }
}
module.exports = {compare,endpoints};
