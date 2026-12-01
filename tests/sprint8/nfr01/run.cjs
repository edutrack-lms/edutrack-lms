'use strict';
const fs=require('node:fs'),path=require('node:path');
const os=require('node:os');
const {source,privatePath}=require('./source.cjs');
const {buildPlan,profiles,requestFor,validResponse,hash,CONCURRENCY,WARMUP_WAVES,MEASURED_WAVES}=require('./plan.cjs');
const {runWaves,evaluate}=require('./engine.cjs');
async function main(){
 const [fixturePath,sutPath,output,execute,...extra]=process.argv.slice(2);
 if(extra.length||execute!=='--execute'||!output||!path.isAbsolute(output))throw new Error('NFR01_USAGE: fixture sut-info new-output-dir --execute');
 const file=privatePath(fixturePath,{existing:true}),sutFile=privatePath(sutPath,{existing:true});
 const fixture=JSON.parse(fs.readFileSync(file)),sut=JSON.parse(fs.readFileSync(sutFile)),src=source(),plan=buildPlan();
 const profile=fixture.nfr01?.profile;
 if(!Object.hasOwn(profiles,profile)||fixture.nfr01.kind!=='NFR01_DATASET_V1'||sut.kind!=='NFR01_SUT_V1'||sut.profile!==profile||sut.replica!==fixture.nfr01.replica||sut.schema!==fixture.schema||sut.role!==fixture.schema+'_runtime'||sut.fixtureFingerprint!==plan.fingerprint||fixture.fingerprint!==plan.fingerprint||hash(fixture.nfr01.matrix)!==hash(plan.matrix))throw new Error('NFR01_INPUT_BINDING');
 if(src.runtimeDirty||src.checkoutSha!==sut.source.checkoutSha||src.runtimeSha256!==sut.source.runtimeSha256||src.checkoutSha!==fixture.nfr01.source.checkoutSha||src.runtimeSha256!==fixture.nfr01.source.runtimeSha256)throw new Error('NFR01_RUNTIME_SOURCE_DRIFT');
 if(process.platform!=='linux'||sut.host?.platform!=='linux'||Number(process.versions.node.split('.')[0])!==22||!/^v22\./.test(sut.node)||!/^PostgreSQL 14\./.test(sut.postgres)||sut.pool.max!==5||sut.pool.connectionTimeoutMillis!==20000||sut.pool.idleTimeoutMillis!==10000||sut.statementTimeoutOverride!==false)throw new Error('NFR01_PINNED_ENVIRONMENT_MISMATCH');
 const base=new URL(sut.baseUrl);if(base.protocol!=='http:'||base.hostname!=='127.0.0.1'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw new Error('NFR01_LOOPBACK_HTTP_ONLY');
 if(fs.existsSync(output))throw new Error('NFR01_OUTPUT_EXISTS');fs.mkdirSync(output,{mode:0o700});
 const report={kind:'NFR01_PROFILE_RUN_V1',profile,replica:fixture.nfr01.replica,startedAt:new Date().toISOString(),source:src,
  fixtureFingerprint:plan.fingerprint,datasetCounts:plan.counts,sut:{pid:sut.pid,startedAt:sut.startedAt,node:sut.node,postgres:sut.postgres,pool:sut.pool,schema:sut.schema,pgSettings:sut.pgSettings,indexCatalogSha256:sut.indexCatalogSha256,indexLogicalSha256:sut.indexLogicalSha256,host:sut.host},
  generatorHost:{platform:process.platform,release:os.release(),arch:os.arch(),logicalCpus:os.cpus().length,totalMemoryBytes:os.totalmem(),identitySha256:hash(os.hostname())},
  protocol:{concurrency:CONCURRENCY,warmupWaves:WARMUP_WAVES,measuredWaves:MEASURED_WAVES,thinkTimeMs:0,deadlineMs:30000,transport:'500 pre-established HTTP/1.1 keep-alive sockets; initial TCP setup excluded and recorded separately',latency:'monotonic request invocation through complete body and JSON parsing; includes agent queue and network; failures retained',quantile:'nearest rank ceil(.95*N)-1'},
  baselineClean:fixture.nfr01.baselineClean,fullNfr01Accepted:false,environmentReview:'PENDING',result:'SETUP_PENDING'};
 const reportFile=path.join(output,'report.json');const save=()=>fs.writeFileSync(reportFile,JSON.stringify(report,null,2)+'\n');save();
 let fd;
 try{
  // Prevent accidental re-use of mutable quiz/enrollment fixtures, including failed runs.
  fs.writeFileSync(privatePath(file+'.nfr01-consumed'),JSON.stringify({profile,replica:report.replica,startedAt:report.startedAt}),{flag:'wx',mode:0o600});
  const health=await fetch(base.origin+'/health',{signal:AbortSignal.timeout(30000)});if(health.status!==200)throw new Error('NFR01_HEALTH');
  const accountById=new Map(fixture.accounts.map(a=>[a.id,a]));const tokens=new Map();
  const needed=profiles[profile][3]==='public'?[]:[...new Set(plan.matrix[0].map(r=>profiles[profile][3]==='instructor'?r.instructorId:r.studentId))];
  // Setup is outside the timed waves; bounded parallelism avoids a hidden login load.
  let cursor=0;
  await Promise.all(Array.from({length:Math.min(4,needed.length)},async()=>{while(cursor<needed.length){const a=accountById.get(needed[cursor++]);if(!a)throw new Error('NFR01_ACCOUNT');
   const r=await fetch(base.origin+'/api/v1/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:a.email,password:a.password}),signal:AbortSignal.timeout(30000)});
   if(r.status!==200)throw new Error('NFR01_SETUP_LOGIN');const b=await r.json();if(b.user?.id!==a.id||typeof b.accessToken!=='string')throw new Error('NFR01_SETUP_IDENTITY');tokens.set(a.id,b.accessToken);
  }}));
  for(const token of tokens.values()){
   const exp=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString()).exp;
   if(!Number.isFinite(exp)||exp*1000-Date.now()<660000)throw new Error('NFR01_TOKEN_LIFETIME');
  }
  const requestsByWave=plan.matrix.map((rows,wave)=>rows.map((row,index)=>{const r=requestFor(profile,row,wave,index,fixture.accounts);return {...r,...(r.actorId?{token:tokens.get(r.actorId)}:{})};}));
  fd=fs.openSync(path.join(output,'samples.jsonl'),'wx',0o600);
  const result=await runWaves({baseUrl:base.origin,requestsByWave,concurrency:CONCURRENCY,validate:(b,r)=>validResponse(profile,b,r),onSample:s=>fs.writeSync(fd,JSON.stringify({...s,phase:s.wave<WARMUP_WAVES?'warmup':'measured'})+'\n')});
  const samples=result.samples.filter(s=>s.wave>=WARMUP_WAVES),waves=result.waves.filter(w=>w.wave>=WARMUP_WAVES);
  report.waveCoverage=result.waves;report.captureStartedAt=result.captureStartedAt;report.connectionSetupMs=result.connectionSetupMs;report.preconnectedSockets=result.preconnectedSockets;report.metrics=evaluate(samples,waves,CONCURRENCY);report.generator=result.generator;
  report.result=report.metrics.result;report.completedAt=new Date().toISOString();
  if(report.result==='FAIL'||report.result==='INVALID')process.exitCode=2;
 }catch{report.result='INVALID_SETUP_OR_CAPTURE';report.error='Private values omitted; preserve new output and consumed fixture for inspection';process.exitCode=2;}
 finally{if(fd!==undefined){fs.closeSync(fd);report.samplesSha256=hash(fs.readFileSync(path.join(output,'samples.jsonl')));}save();}
 console.log(JSON.stringify({profile,result:report.result,fullNfr01Accepted:false,report:reportFile}));
}
main().catch(()=>{console.error('NFR01_RUN_REFUSED (private values omitted)');process.exitCode=2;});
