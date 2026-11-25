'use strict';
const fs=require('node:fs'),path=require('node:path');
const {profiles,hash,CONCURRENCY,MEASURED_WAVES,WARMUP_WAVES}=require('./plan.cjs');
const {evaluate}=require('./engine.cjs');
function aggregate(files){
 const seen=new Set(),results=[];let binding;
 for(const file of files){
  const r=JSON.parse(fs.readFileSync(file));
  const key=r.profile+'/'+r.replica;
  if(r.kind!=='NFR01_PROFILE_RUN_V1'||!Object.hasOwn(profiles,r.profile)||![1,2,3].includes(r.replica)||seen.has(key))throw new Error('NFR01_REPORT_IDENTITY');seen.add(key);
  const b=hash({sha:r.source.checkoutSha,runtime:r.source.runtimeSha256,tooling:r.source.toolingSha256,fixture:r.fixtureFingerprint,protocol:r.protocol,
   sutNode:r.sut.node,postgres:r.sut.postgres,pool:r.sut.pool,pgSettings:r.sut.pgSettings,indexLogicalSha256:r.sut.indexLogicalSha256,sutHost:r.sut.host,generatorHost:r.generatorHost,generatorNode:r.generator?.node});
  if(binding&&binding!==b)throw new Error('NFR01_REPORT_SOURCE_OR_CONFIG_DRIFT');binding=b;
  let metrics=null;
  if(r.result!=='INVALID_SETUP_OR_CAPTURE'){
   const raw=fs.readFileSync(path.join(path.dirname(file),'samples.jsonl'));
   if(hash(raw)!==r.samplesSha256)throw new Error('NFR01_SAMPLES_HASH_MISMATCH');
   const samples=raw.toString().trim().split('\n').filter(Boolean).map(JSON.parse);
   const measured=samples.filter(s=>s.phase==='measured');
   const waves=r.waveCoverage.filter(w=>w.wave>=WARMUP_WAVES);
   if(measured.length!==CONCURRENCY*MEASURED_WAVES||waves.length!==MEASURED_WAVES)throw new Error('NFR01_SAMPLE_COVERAGE');
   metrics=evaluate(measured,waves,CONCURRENCY);
  }
  results.push({profile:r.profile,replica:r.replica,result:metrics?.result||r.result,metrics});
 }
 const missing=Object.keys(profiles).flatMap(p=>[1,2,3].filter(i=>!seen.has(p+'/'+i)).map(i=>p+'/'+i));
 return {kind:'NFR01_CAMPAIGN_SUMMARY_V1',reports:results,missing,allProfileMetricsPass:!missing.length&&results.every(r=>r.result==='METRICS_PASS_PENDING_ENVIRONMENT_REVIEW'),
  fullNfr01Accepted:false,acceptance:'PENDING_ENVIRONMENT_RESOURCE_RESET_REVIEW_AND_TWO_SRS_ROUTE_DECISIONS',rule:'Each profile AND each replica must satisfy strict P95<500ms, >=95% requests<500ms and zero unexpected errors; no median hides a failed replica'};
}
if(require.main===module){try{const [output,...files]=process.argv.slice(2);if(!output||!files.length||fs.existsSync(output))throw new Error('NFR01_AGGREGATE_USAGE');const report=aggregate(files);fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({reports:report.reports.length,missing:report.missing.length,fullNfr01Accepted:false}));}catch{console.error('NFR01_AGGREGATE_REFUSED');process.exitCode=2;}}
module.exports={aggregate};
