'use strict';
const fs=require('node:fs'),path=require('node:path'),{execFileSync,spawnSync}=require('node:child_process'),{randomBytes}=require('node:crypto');
const root='/Users/mac/edutrack-lms',dir='/private/tmp/s8-api-fix-private-20261125',out=root+'/docs/evidence/sprint8-quan-api-fixes-20261125';
const container='edutrack-s8-api-fixes-20261125';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
 require(root+'/scripts/local/control.cjs').assertLocalDocker();
 if(fs.existsSync(dir))throw new Error('PRIVATE_DIRECTORY_EXISTS');
 fs.mkdirSync(dir,{mode:0o700});fs.mkdirSync(out,{recursive:true});
 const password=randomBytes(24).toString('hex');fs.writeFileSync(dir+'/postgres_password',password,{mode:0o600,flag:'wx'});
 let created=false;
 const report={kind:'API_CONTRACT_BACKEND_REGRESSION',node:process.version,source:require(root+'/tests/sprint8/nfr01/source.cjs').source(),nfr01PerformanceRun:'NOT_RUN',fullNfr01Accepted:false};
 try{
  execFileSync('docker',['run','--detach','--name',container,'--env','POSTGRES_USER=postgres','--env','POSTGRES_DB=edutrack_s7_api_contract_test','--env','POSTGRES_PASSWORD_FILE=/run/secrets/postgres_password','--mount',`type=bind,src=${dir}/postgres_password,dst=/run/secrets/postgres_password,readonly`,'--publish','127.0.0.1::5432','postgres:14-alpine'],{stdio:['ignore','pipe','pipe']});created=true;
  let ready=false;for(let i=0;i<60;i++){try{execFileSync('docker',['exec',container,'pg_isready','-U','postgres','-d','edutrack_s7_api_contract_test'],{stdio:'ignore'});ready=true;break;}catch{await pause(500);}}
  if(!ready)throw new Error('POSTGRES_NOT_READY');
  const port=execFileSync('docker',['inspect','--format','{{(index (index .NetworkSettings.Ports "5432/tcp") 0).HostPort}}',container],{encoding:'utf8'}).trim();
  const url=new URL(`postgres://postgres@127.0.0.1:${port}/edutrack_s7_api_contract_test`);url.password=password;
  fs.writeFileSync(dir+'/config.json',JSON.stringify({databaseUrl:url.toString()}),{mode:0o600,flag:'wx'});
  report.database={version:execFileSync('docker',['exec',container,'psql','-U','postgres','-d','edutrack_s7_api_contract_test','-tAc','SHOW server_version'],{encoding:'utf8'}).trim(),isolated:true,sharedNeonTouched:false};
  const result=spawnSync(process.execPath,[root+'/scripts/sprint7-backend-check.cjs',dir+'/config.json','--initialize-empty','--regression'],{cwd:root,encoding:'utf8',maxBuffer:30*1024*1024});
  const log=(result.stdout||'')+'\n'+(result.stderr||'');fs.writeFileSync(dir+'/regression.log',log,{mode:0o600,flag:'wx'});
  const privateValues=[password,url.toString()];
  const dotenv=require(root+'/backend/node_modules/dotenv');
  if(fs.existsSync(root+'/backend/.env'))privateValues.push(...Object.values(dotenv.parse(fs.readFileSync(root+'/backend/.env'))).filter(v=>v.length>=12));
  if(privateValues.some(v=>v&&log.includes(v)))throw new Error('SECRET_SCAN_BLOCKED_LOG_EXPORT');
  const publicLog=log.split('\n').map(line=>line.trimEnd()).join('\n').trimEnd()+'\n';
  report.logExport={rawSha256:require('node:crypto').createHash('sha256').update(log).digest('hex'),publicSha256:require('node:crypto').createHash('sha256').update(publicLog).digest('hex'),normalization:'Strip trailing whitespace per line and blank lines at EOF; raw output retained privately. No result/status content altered.'};
  fs.writeFileSync(out+'/backend-regression.txt',publicLog,{flag:'wx'});
  report.exitCode=result.status;
  report.status=result.status===0?'PASS':'FAIL';
  const count=label=>{const m=log.match(new RegExp('(?:# |ℹ )'+label+' (\\d+)'));return m?Number(m[1]):null;};
  report.tests={total:count('tests'),pass:count('pass'),fail:count('fail'),skip:count('skipped'),cancelled:count('cancelled')};
  report.credentialScan='PASS';
 }catch(e){report.status='FAIL';report.error=e.message;fs.writeFileSync(dir+'/setup-error.log',String(e.stack),{mode:0o600});}
 finally{
  if(created){execFileSync('docker',['stop',container],{stdio:['ignore','pipe','pipe']});report.containerStopped=true;report.storagePreserved=true;}
  fs.writeFileSync(out+'/backend-regression.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({status:report.status,tests:report.tests,containerStopped:report.containerStopped,nfr01PerformanceRun:'NOT_RUN'}));
  if(report.status!=='PASS')process.exitCode=1;
 }
}
main().catch(()=>{console.error('API_FIX_VALIDATION_REFUSED; inspect private setup diagnostics.');process.exitCode=1;});
