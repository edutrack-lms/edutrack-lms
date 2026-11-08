const test = require('node:test');
const assert = require('node:assert/strict');
const {compare,endpoints} = require('./compare.cjs');
function runs() {
  return [1,2,3].flatMap(pair => [100,1000].map(vus => ({meta:{pair,vus,sourceSha:'test-only',scriptSha256:'test-only',
    configSha256:'test-only',hardwareSha256:'test-only',indexSha256:'test-only',datasetFingerprint:'test-only',k6Version:'1.4.0',
    targetType:'isolated_test',warmupSeconds:60,steadySeconds:300,cooldownSeconds:30,thinkSeconds:3,
    fixtureResetVerified:true,monitoringValid:true,evidence:['unit-test-only']},summary:{metrics:{
      ...Object.fromEntries(endpoints.map(k=>[`s7_${k}`,{values:{'p(95)':vus === 100 ? 100 : 119}}])),
      ...Object.fromEntries(endpoints.map(k=>[`s7_samples_${k}`,{values:{count:100}}])),
      s7_steady_identities:{values:{count:vus}},s7_failures:{values:{rate:0}},s7_checks:{values:{rate:1}}
    }}})));
}
test('requires six comparable pairs, complete endpoint metrics and monitored maintained VUs', () => {
  assert.equal(compare(runs()).status,'PASS'); // Synthetic algorithm unit input, never product evidence.
  assert.equal(compare(runs().slice(1)).status,'INVALID');
  for (const edit of [r=>r[1].meta.sourceSha='other',r=>r[1].meta.monitoringValid=false,
    r=>delete r[1].summary.metrics.s7_analytics_videos,r=>r[1].summary.metrics.s7_steady_identities.values.count=999]) {
    const input = runs();edit(input);assert.equal(compare(input).status,'INVALID');
  }
});
test('accepts actual k6 --summary-export flat layout, including Rate.value', () => {
  const input=runs();
  for (const r of input) r.summary.metrics=Object.fromEntries(Object.entries(r.summary.metrics).map(([key,m])=>
    [key,['s7_failures','s7_checks'].includes(key)?{value:m.values.rate,passes:100,fails:0}:m.values]));
  assert.equal(compare(input).status,'PASS');
  input[1].summary.metrics.s7_failures.value=0.01;
  assert.equal(compare(input).status,'FAIL');
});
test('one slow endpoint cannot be concealed by the whole-workload statistic', () => {
  const input = runs();
  for (const r of input.filter(r=>r.meta.vus===1000)) r.summary.metrics.s7_risk_students.values['p(95)']=120;
  const result = compare(input);assert.equal(result.status,'FAIL');
  assert.equal(result.comparison.find(r=>r.endpoint==='risk_students').pass,false);
});
test('each run enforces strict failure <1% and checks >=99%; comparison uses medians', () => {
  let input = runs();input[0].summary.metrics.s7_failures.values.rate=0.01;assert.equal(compare(input).status,'FAIL');
  input=runs();input[0].summary.metrics.s7_checks.values.rate=0.99;assert.equal(compare(input).status,'PASS');
  input[0].summary.metrics.s7_checks.values.rate=0.989;assert.equal(compare(input).status,'FAIL');
  input=runs();input[1].summary.metrics.s7_workload.values['p(95)']=999;assert.equal(compare(input).status,'PASS');
});
