'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawn,execFileSync}=require('node:child_process'),{randomBytes}=require('node:crypto');
const root='/Users/mac/edutrack-lms',dir='/private/tmp/s8-nfr01-prepare-private-20261125',out=root+'/docs/evidence/sprint8-quan-api-audit-nfr01-20261125';
const container='edutrack-nfr01-prepare-20261125';
const {profiles,requestFor,validResponse}=require(root+'/tests/sprint8/nfr01/plan.cjs');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
 require(root+'/scripts/local/control.cjs').assertLocalDocker();
 if(fs.existsSync(dir))throw new Error('SMOKE_PRIVATE_EXISTS');fs.mkdirSync(dir,{mode:0o700});
 const password=randomBytes(24).toString('hex');fs.writeFileSync(dir+'/postgres_password',password,{mode:0o600,flag:'wx'});
 let created=false,child;
 const report={kind:'NFR01_PREPARATION_INTEGRATION_SMOKE',productNfr01Status:'NOT_RUN',fullNfr01Accepted:false,checks:[],generatorNode:process.version};
 try{
  execFileSync('docker',['run','--detach','--name',container,'--env','POSTGRES_USER=postgres','--env','POSTGRES_DB=edutrack_nfr01_prepare_test','--env','POSTGRES_PASSWORD_FILE=/run/secrets/postgres_password','--mount',`type=bind,src=${dir}/postgres_password,dst=/run/secrets/postgres_password,readonly`,'--publish','127.0.0.1::5432','postgres:14-alpine'],{stdio:['ignore','pipe','pipe']});created=true;
  let ready=false;for(let i=0;i<60;i++){try{execFileSync('docker',['exec',container,'pg_isready','-U','postgres','-d','edutrack_nfr01_prepare_test'],{stdio:'ignore'});ready=true;break;}catch{await pause(500);}}
  if(!ready)throw new Error('SMOKE_PG_NOT_READY');
  const port=execFileSync('docker',['inspect','--format','{{(index (index .NetworkSettings.Ports "5432/tcp") 0).HostPort}}',container],{encoding:'utf8'}).trim();
  const url=new URL(`postgres://postgres@127.0.0.1:${port}/edutrack_nfr01_prepare_test`);url.password=password;
  fs.writeFileSync(dir+'/config.json',JSON.stringify({databaseUrl:url.toString(),schema:'s7_tu_nfr01_smoke25',password:randomBytes(24).toString('hex'),profile:'quiz_submit',replica:1}),{mode:0o600,flag:'wx'});
  const prepared=execFileSync(process.execPath,[root+'/tests/sprint8/nfr01/prepare.cjs',dir+'/config.json',dir+'/fixture.json'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']});
  report.prepared=JSON.parse(prepared.trim());report.checks.push({id:'prepare-full-dataset',status:'PASS'});
  const log=fs.openSync(dir+'/sut.log','wx',0o600);
  child=spawn(process.execPath,[root+'/tests/sprint8/nfr01/start-local.cjs',dir+'/fixture.json',dir+'/sut.json',dir+'/pool.jsonl'],{cwd:root,stdio:['ignore',log,log]});fs.closeSync(log);
  for(let i=0;i<80&&!fs.existsSync(dir+'/sut.json');i++){if(child.exitCode!==null)throw new Error('SMOKE_SUT_EXITED');await pause(250);}
  const sut=JSON.parse(fs.readFileSync(dir+'/sut.json')),fixture=JSON.parse(fs.readFileSync(dir+'/fixture.json'));
  report.sut={node:sut.node,postgres:sut.postgres,source:sut.source,pool:sut.pool,statementTimeoutOverride:sut.statementTimeoutOverride};
  const row=fixture.nfr01.matrix[0][0],tokens=new Map();
  for(const actorId of [row.studentId,row.instructorId]){
   const a=fixture.accounts.find(a=>a.id===actorId);
   const r=await fetch(sut.baseUrl+'/api/v1/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:a.email,password:a.password})});
   if(r.status!==200)throw new Error('SMOKE_AUTH');tokens.set(actorId,(await r.json()).accessToken);
  }
  for(const profile of Object.keys(profiles)){
   const req=requestFor(profile,row,0,0,fixture.accounts);
   const r=await fetch(sut.baseUrl+req.path,{method:req.method,headers:{...(req.actorId?{authorization:'Bearer '+tokens.get(req.actorId)}:{}),...(req.body?{'content-type':'application/json'}:{})},...(req.body?{body:JSON.stringify(req.body)}:{}),signal:AbortSignal.timeout(30000)});
   const body=await r.json(),valid=r.status===req.status&&validResponse(profile,body);
   report.checks.push({profile,method:req.method,expectedStatus:req.status,actualStatus:r.status,shapeValid:valid,status:valid?'PASS':'FAIL'});
   if(!valid)throw new Error('SMOKE_PROFILE_FAILED');
  }
  report.status='PASS';report.fixtureConsumedBySmoke=true;
 }catch{report.status='FAIL';report.error='Preparation smoke failed; private diagnostics retained, no payloads/credentials emitted';process.exitCode=1;}
 finally{
  if(child&&child.exitCode===null){child.kill('SIGTERM');await Promise.race([new Promise(r=>child.once('exit',r)),pause(10000)]);if(child.exitCode===null)child.kill('SIGKILL');}
  if(created){execFileSync('docker',['stop',container],{stdio:['ignore','pipe','pipe']});report.containerStopped=true;report.storagePreserved=true;}
  report.counts={pass:report.checks.filter(c=>c.status==='PASS').length,fail:report.status==='FAIL'?1:0};
  fs.writeFileSync(out+'/preparation-smoke.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,counts:report.counts,productNfr01Status:'NOT_RUN',containerStopped:report.containerStopped}));
 }
}
main().catch(()=>{console.error('NFR01_SMOKE_SETUP_REFUSED (private values omitted)');process.exitCode=1;});
