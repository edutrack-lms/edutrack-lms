'use strict';
const fs=require('node:fs'),{spawn,execFileSync}=require('node:child_process');
const root='/Users/mac/edutrack-lms',dir='/private/tmp/s8-nfr01-prepare-private-20261125',container='edutrack-nfr01-prepare-20261125';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){let child;const report={kind:'NFR01_METADATA_READ_ONLY_SMOKE',performanceStatus:'NOT_RUN',fullNfr01Accepted:false};
 try{require(root+'/scripts/local/control.cjs').assertLocalDocker();execFileSync('docker',['start',container],{stdio:['ignore','pipe','pipe']});
  let ready=false;for(let i=0;i<60;i++){try{execFileSync('docker',['exec',container,'pg_isready','-U','postgres','-d','edutrack_nfr01_prepare_test'],{stdio:'ignore'});ready=true;break;}catch{await pause(250);}}if(!ready)throw new Error('PG');
  const port=execFileSync('docker',['inspect','--format','{{(index (index .NetworkSettings.Ports "5432/tcp") 0).HostPort}}',container],{encoding:'utf8'}).trim();
  const fixture=JSON.parse(fs.readFileSync(dir+'/fixture.json'));for(const key of ['databaseUrl']){const u=new URL(fixture[key]);u.port=port;fixture[key]=u.toString();}for(const key of Object.keys(fixture.connections)){const u=new URL(fixture.connections[key]);u.port=port;fixture.connections[key]=u.toString();}fs.writeFileSync(dir+'/fixture.json',JSON.stringify(fixture,null,2)+'\n',{mode:0o600});
  const fd=fs.openSync(dir+'/sut-metadata2.log','wx',0o600);child=spawn(process.execPath,[root+'/tests/sprint8/nfr01/start-local.cjs',dir+'/fixture.json',dir+'/sut-metadata2.json',dir+'/pool-metadata2.jsonl'],{cwd:root,stdio:['ignore',fd,fd]});fs.closeSync(fd);
  for(let i=0;i<80&&(!fs.existsSync(dir+'/sut-metadata2.json')||!fs.statSync(dir+'/sut-metadata2.json').size);i++){if(child.exitCode!==null)throw new Error('SUT');await pause(250);}
  const m=JSON.parse(fs.readFileSync(dir+'/sut-metadata2.json'));if(!m.pgSettings||!/^[a-f0-9]{64}$/.test(m.indexCatalogSha256)||!/^[a-f0-9]{64}$/.test(m.indexLogicalSha256))throw new Error('METADATA');
  if((await fetch(m.baseUrl+'/health')).status!==200)throw new Error('HEALTH');
  report.status='PASS';report.source=m.source;report.pgSettings=m.pgSettings;report.indexCatalogSha256=m.indexCatalogSha256;report.indexLogicalSha256=m.indexLogicalSha256;report.pool=m.pool;report.host=m.host;report.generatorNode=process.version;
 }catch{report.status='FAIL';process.exitCode=1;}
 finally{if(child&&child.exitCode===null){child.kill('SIGTERM');await Promise.race([new Promise(r=>child.once('exit',r)),pause(10000)]);if(child.exitCode===null)child.kill('SIGKILL');}execFileSync('docker',['stop',container],{stdio:['ignore','pipe','pipe']});report.containerStopped=true;report.storagePreserved=true;fs.writeFileSync(root+'/docs/evidence/sprint8-quan-api-audit-nfr01-20261125/metadata-smoke2.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,containerStopped:true,performanceStatus:'NOT_RUN'}));}
}
main().catch(()=>{console.error('NFR01_METADATA_SMOKE_FAILED');process.exitCode=1;});
