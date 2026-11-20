'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {spawn}=require('node:child_process');
const lib=require('../../../scripts/lib/sprint7-resource-tree.cjs');
const cfg={runId:'resource-unit',durationSeconds:1,intervalMs:1000,participants:{},expectedEnvelope:{cpuCores:2,memoryBytes:8*1024**3}};
function temp(t){const p=fs.mkdtempSync(path.join(os.tmpdir(),'s7-resource-'));fs.chmodSync(p,0o700);t.after(()=>fs.rmSync(p,{recursive:true,force:true}));return p;}
function write(p,text){fs.mkdirSync(path.dirname(p),{recursive:true,mode:0o700});fs.writeFileSync(p,text,{mode:0o600});}
function stat(pid,ppid,start=123){const f=Array(22).fill('0');f[0]='S';f[1]=String(ppid);f[11]='20';f[12]='3';f[19]=String(start);return `${pid} (private ) process name) ${f.join(' ')}`;}
test('proc parsing preserves PID identity with parentheses without exposing comm',()=>{
 assert.deepEqual(lib.parseStat(stat(20,2)),{pid:20,ppid:2,startTimeTicks:123,cpuUserTicks:20,cpuSystemTicks:3});
 assert.throws(()=>lib.parseStat('bad'));
});
test('descendants include postmaster, nested workers and no unrelated processes',()=>{
 const rows=[lib.parseStat(stat(20,2)),lib.parseStat(stat(21,20)),lib.parseStat(stat(22,21)),lib.parseStat(stat(30,2))];
 assert.deepEqual(lib.descendants(rows,20).map(x=>x.pid),[20,21,22]);
 assert.equal(lib.maskCount('0-1,4,7-8'),5);assert.equal(lib.maskCount('0-2,2-4'),null);
});
test('effective ceilings include restrictive ancestors and cpuset, not declared Docker limits',()=>{
 const values={'/cg/team/db/cpu.max':'max 100000','/cg/team/db/memory.max':'max','/cg/team/db/cpuset.cpus.effective':'0-3',
 '/cg/team/cpu.max':'200000 100000','/cg/team/memory.max':String(8*1024**3),'/cg/team/cpuset.cpus.effective':'0-3'};
 const r=lib.cgroupChain('/team/db',{root:'/',mountpoint:'/cg'},file=>values[file]??null);
 assert.equal(r.status,'OBSERVED_VISIBLE_ANCESTORS');assert.equal(r.visibleCpuUpperBound,2);assert.equal(r.visibleMemoryUpperBoundBytes,8*1024**3);
 assert.equal(r.ancestors.length,3);
 assert.equal(lib.cgroupChain('/team',null).status,'UNAVAILABLE');
 assert.equal(lib.cgroupChain('/team',{root:'/hidden',mountpoint:'/cg'}).reason,'CGROUP_ANCESTORS_NOT_FULLY_VISIBLE');
 assert.equal(lib.cgroupChain('/../escape',{root:'/',mountpoint:'/cg'}).status,'UNAVAILABLE');
 assert.equal(lib.cgroupChain('/team/db',{root:'/',mountpoint:'/cg'},()=>null).status,'INCOMPLETE');
});
test('process tree measures every worker, labels RSS sharing and records PSS availability',t=>{
 const root=temp(t),proc=path.join(root,'proc'),cg=path.join(root,'cg');
 for(const [pid,ppid] of [[20,2],[21,20],[22,21],[30,2]]){
  write(path.join(proc,String(pid),'stat'),stat(pid,ppid));write(path.join(proc,String(pid),'status'),'VmRSS:\t100 kB\n');
  write(path.join(proc,String(pid),'cgroup'),'0::/team/db\n');write(path.join(proc,String(pid),'smaps_rollup'),'Pss: 60 kB\n');
 }
 for(const g of ['team','team/db']){write(path.join(cg,g,'cpu.max'),'200000 100000');write(path.join(cg,g,'memory.max'),String(8*1024**3));}
 let r=lib.sampleTree(20,lib.processTable(proc),{proc,mount:{root:'/',mountpoint:cg}});
 assert.equal(r.status,'OBSERVED');assert.equal(r.members.length,3);assert.equal(r.rssSumBytes,300*1024);assert.equal(r.pssSumBytes,180*1024);
 assert.match(r.limitation,/shared pages/);assert.doesNotMatch(JSON.stringify(r),/private \) process/);
 fs.unlinkSync(path.join(proc,'22','smaps_rollup'));
 r=lib.sampleTree(20,lib.processTable(proc),{proc,mount:{root:'/',mountpoint:cg}});assert.equal(r.pssSumBytes,null);
 const old=lib.processTable(proc);write(path.join(proc,'21','stat'),stat(21,20,999));
 r=lib.sampleTree(20,old,{proc,mount:{root:'/',mountpoint:cg}});assert.equal(r.status,'INCOMPLETE');assert.ok(r.omissions.some(x=>x.includes('21')));
 assert.equal(lib.sampleTree(99,old,{proc,mount:null}).status,'UNAVAILABLE');
});
test('Docker reads allowlisted identity/limits only, never Env or wholesale HostConfig',()=>{
 const r=lib.dockerIdentity('edutrack-s7-db',args=>{
  assert.equal(args[0],'inspect');assert.doesNotMatch(args[2],/json \.HostConfig\}\}|\.Env|\.Args/);
  return JSON.stringify({id:'a'.repeat(64),pid:20,startedAt:'2026-11-20T03:00:00Z',running:true,image:'sha256:'+'b'.repeat(64),declared:{memoryBytes:2*1024**3}});
 });
 assert.equal(r.pid,20);assert.equal(r.declared.memoryBytes,2*1024**3);
 assert.throws(()=>lib.dockerIdentity('edutrack-s7-db',()=>JSON.stringify({...r,running:false})));
});
test('overlapping role trees, mismatched shared envelope and missing roles remain blockers',()=>{
 const tree={status:'OBSERVED',rootPid:20,members:[{pid:20,startTimeTicks:123,cgroupPath:'/team'}],cgroups:[{group:'/team'}],omissions:[]};
 const r=lib.sample({...cfg,participants:{generator:{kind:'pid',pid:20},sut:{kind:'pid',pid:20},db:{kind:'pid',pid:20}}},
 {processTable:()=>({rows:[],unreadablePids:[]}),mountV2:()=>({root:'/',mountpoint:'/cg'}),sampleTree:()=>structuredClone(tree),readCgroupFile:()=>null});
 assert.ok(r.omissions.includes('ROLE_PROCESS_OVERLAP:generator:sut'));assert.ok(r.omissions.includes('DECLARED_EFFECTIVE_ENVELOPE_MISMATCH'));
 const absent=lib.sample(cfg,{processTable:()=>({rows:[],unreadablePids:[]}),mountV2:()=>null});
 for(const role of ['GENERATOR','SUT','DB'])assert.ok(absent.omissions.includes(role+'_NOT_OBSERVED'));
 assert.ok(absent.omissions.includes('SHARED_ENVELOPE_UNVERIFIED'));
});
test('container PID namespace mismatch and restart during a sample cannot produce observed coverage',()=>{
 let count=0;
 const r=lib.sample({...cfg,participants:{db:{kind:'docker',container:'edutrack-s7-db'}}},{
 processTable:()=>({rows:[],unreadablePids:[]}),mountV2:()=>null,
 dockerIdentity:()=>({id:'a'.repeat(64),pid:20,startedAt:String(count++),image:'sha256:'+'b'.repeat(64),declared:{}}),
 sampleTree:()=>({status:'OBSERVED',members:[{pid:20,cgroupPath:'/unrelated'}],omissions:[]})});
 assert.equal(r.roles.db.status,'INCOMPLETE');assert.ok(r.roles.db.omissions.includes('CONTAINER_CHANGED_DURING_SAMPLE'));
 assert.ok(r.roles.db.omissions.includes('CONTAINER_PID_NAMESPACE_LINK_UNVERIFIED'));
});
test('bounded collection keeps root changes and actual sample gaps, never emits validity flags',async()=>{
 let clock=0,id=1;
 const r=await lib.collect(cfg,{now:()=>clock,sleep:async ms=>{clock+=ms;},sample:()=>{
 const result={roles:{},omissions:[]};for(const role of ['generator','sut','db'])result.roles[role]={rootPid:id,members:[{pid:id,startTimeTicks:id}]};id++;clock+=50;return result;
 }});
 assert.equal(r.samples.length,2);assert.equal(r.maxObservedGapMs,1000);assert.equal(r.samples[0].sampleDurationMs,50);
 assert.ok(r.omissions.includes('DB_ROOT_CHANGED_BETWEEN_SAMPLES'));assert.equal(r.fullLoadResult,false);
 assert.equal('monitoringValid' in r,false);assert.equal('fixtureResetVerified' in r,false);
 assert.equal(r.status,'BLOCKED_RESOURCE_EVIDENCE_INCOMPLETE');
});
test('unsafe config and remote Docker role names are rejected before collection',()=>{
 for(const edit of [{durationSeconds:601},{intervalMs:1},{participants:{secret:{kind:'pid',pid:2}}},
 {participants:{db:{kind:'docker',container:'production'}}},{participants:{sut:{kind:'pid',pid:1}}},
 {expectedEnvelope:{cpuCores:2,memoryBytes:-1}},{participants:{db:{kind:'pid',pid:20,password:'NEVER_PRINT'}}}])assert.throws(()=>lib.validate({...cfg,...edit}));
});
test('live process-tree smoke includes a real child without treating it as a workload qualification',async t=>{
 const child=spawn(process.execPath,['-e',"const {spawn}=require('node:child_process');const child=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});process.on('SIGTERM',()=>{child.kill();process.exit(0);});console.log(child.pid);setInterval(()=>{},1000);"],{stdio:['ignore','pipe','ignore']});
 t.after(()=>child.kill('SIGTERM'));
 const worker=await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('child timeout')),5000);child.stdout.once('data',b=>{clearTimeout(timeout);resolve(Number(b.toString().trim()));});child.once('error',reject);});
 const r=lib.sampleTree(child.pid,lib.processTable());
 assert.ok(r.members.some(p=>p.pid===child.pid));assert.ok(r.members.some(p=>p.pid===worker));
 assert.ok(r.members.every(p=>Number.isSafeInteger(p.startTimeTicks)&&p.rssBytes>0));
 assert.match(r.limitation,/Point-in-time/);
});
test('CLI captures missing prerequisites safely, preserves 0600 and refuses overwrite or broad config',t=>{
 const dir=temp(t),file=path.join(dir,'config.json'),out=path.join(dir,'resource.json');
 write(file,JSON.stringify(cfg));
 const cli=path.resolve(__dirname,'../../../scripts/sprint7-resource-tree.cjs');
 const r=spawnSync(process.execPath,[cli,file,out],{encoding:'utf8'});
 assert.equal(r.status,0);assert.equal(fs.statSync(out).mode&0o777,0o600);
 const report=JSON.parse(fs.readFileSync(out,'utf8'));assert.equal(report.status,'BLOCKED_RESOURCE_EVIDENCE_INCOMPLETE');
 const original=fs.readFileSync(out,'utf8');assert.equal(spawnSync(process.execPath,[cli,file,out]).status,1);assert.equal(fs.readFileSync(out,'utf8'),original);
 fs.chmodSync(file,0o644);assert.equal(spawnSync(process.execPath,[cli,file,path.join(dir,'other.json')]).status,1);assert.equal(fs.existsSync(path.join(dir,'other.json')),false);
});
