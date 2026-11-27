'use strict';
const {buildPlan,profiles,CONCURRENCY,WARMUP_WAVES,MEASURED_WAVES}=require('./plan.cjs');
const p=buildPlan();
console.log(JSON.stringify({kind:p.kind,seed:p.seed,asOf:p.asOf,fingerprint:p.fingerprint,counts:p.counts,baseFingerprint:p.baseFingerprint,
 concurrency:CONCURRENCY,warmupWaves:WARMUP_WAVES,measuredWaves:MEASURED_WAVES,measuredRequestsPerProfile:CONCURRENCY*MEASURED_WAVES,
 replicas:3,profiles:Object.entries(profiles).map(([key,[method,path,status,role]])=>({key,method,path,expectedStatus:status,role})),
 productRequestsExecuted:0,performanceStatus:'NOT_RUN',fullNfr01Accepted:false},null,2));
