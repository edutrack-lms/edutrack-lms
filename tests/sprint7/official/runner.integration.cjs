'use strict';
// Infrastructure verification with synthetic empty-class rows. This is not Linh's official expected.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync,spawn}=require('node:child_process');
const {sha256}=require('../../../scripts/lib/sprint7-official-input.cjs');
const {readPrivate}=require('../../../scripts/lib/sprint7-load-evidence.cjs');
const [configFile,directory,...extra]=process.argv.slice(2);assert.ok(configFile&&directory&&!extra.length);
assert.ok(path.isAbsolute(directory)&&!fs.existsSync(directory));fs.mkdirSync(directory,{mode:0o700});
const cfg=readPrivate(configFile),write=(name,value)=>{const p=path.join(directory,name);fs.writeFileSync(p,JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});return p;};
const owner='11111111-1111-4111-8111-111111111111',student='22222222-2222-4222-8222-222222222222',course='33333333-3333-4333-8333-333333333333';
const raw={version:1,kind:'SPRINT7_RAW_ROWS',author:'AUTOMATED_RUNNER_TEST_NOT_LINH',independentFromImplementation:true,
  asOf:'2026-11-09T12:00:00Z',datasets:['S7-A'],tables:{
    users:[{id:owner,name:'synthetic owner',email:'owner@runner.test',role:'instructor',password_hash:'synthetic-unused'},
      {id:student,name:'synthetic student',email:'student@runner.test',role:'student',password_hash:'synthetic-unused'}],
    courses:[{id:course,instructor_id:owner,title:'Synthetic empty class',status:'published'}],
    modules:[{id:'44444444-4444-4444-8444-444444444444',course_id:course,title:'No required lessons',order_index:0}]},
  requests:['overview','videos','quizzes','risk'].map(endpoint=>({id:'S7-A-'+endpoint.toUpperCase(),dataset:'S7-A',endpoint,courseId:course,actorId:owner}))};
raw.requests.push({id:'S7-A-GUEST',dataset:'S7-A',endpoint:'overview',courseId:course,actorId:null},
  {id:'S7-A-STUDENT',dataset:'S7-A',endpoint:'risk',courseId:course,actorId:student});
const rawFile=write('raw.json',raw),rawInputSha256=sha256(fs.readFileSync(rawFile));
const cases=[['OWNER-STATUS','/api/S7-A-OVERVIEW/status',200],['EMPTY','/api/S7-A-OVERVIEW/body/eligibleStudents',0],
  ['NULL','/api/S7-A-OVERVIEW/body/modules/0/completionRate',null],['HISTOGRAM','/api/S7-A-OVERVIEW/body/scoreHistogram/sampleCount',0],
  ['CLOCK','/api/S7-A-RISK/body/generatedAt','2026-11-09T12:00:00.000Z'],['GUEST','/api/S7-A-GUEST/status',401],
  ['STUDENT','/api/S7-A-STUDENT/status',403],['DB','/db/counts/courses',1]].map(([name,pointer,expected])=>({id:'S7-A-RUNNER-'+name,dataset:'S7-A',channel:name==='DB'?'db':'api',pointer,expected}));
cases.push({id:'S7-A-UI-PENDING',dataset:'S7-A',channel:'ui',pointer:'/ui/not-collected',expected:0});
const expected={version:1,kind:'INDEPENDENT_SPRINT7_EXPECTED',author:'AUTOMATED_RUNNER_TEST_NOT_LINH',independentFromImplementation:true,rawInputSha256,asOf:raw.asOf,cases};
const expectedFile=write('expected.json',expected),runner=path.resolve(__dirname,'../../../scripts/sprint7-official-qa.cjs');
// Test-only fault injection: replace a private source path immediately after its guarded fd read.
const preload=path.join(directory,'source-swap-preload.cjs');
fs.writeFileSync(preload,`'use strict';
const fs=require('node:fs'),original=fs.readFileSync;
const swaps=JSON.parse(process.env.S7_TEST_SOURCE_SWAPS||'[]').map(s=>({...s,identity:fs.statSync(s.target)}));
fs.readFileSync=function(file,...args){
 const bytes=original.call(fs,file,...args);
 if(typeof file==='number'){
  const stat=fs.fstatSync(file);
  for(const swap of swaps)if(!swap.done&&stat.dev===swap.identity.dev&&stat.ino===swap.identity.ino){
   swap.done=true;fs.renameSync(swap.replacement,swap.target);
  }
 }
 return bytes;
};
`,{flag:'wx',mode:0o600});
function run(name,input,technical=false,swaps=[]){
  const config=write(name+'-config.json',{databaseUrl:cfg.databaseUrl,rawFile,expectedFile,...input});
  const output=path.join(directory,name);
  const child=spawnSync(process.execPath,[...(swaps.length?['--require',preload]:[]),runner,config,output,...(technical?['--technical']:[])],
    {encoding:'utf8',env:{...process.env,S7_TEST_SOURCE_SWAPS:JSON.stringify(swaps)}});
  const reportFile=path.join(output,'comparison.json');
  return {status:child.status,output,report:fs.existsSync(reportFile)?JSON.parse(fs.readFileSync(reportFile)):null};
}
const positive=run('positive',{});
assert.equal(positive.status,0,JSON.stringify(positive.report));
assert.equal(positive.report.status,'COMPARISON_PASS');assert.deepEqual(positive.report.counts,{pass:8,fail:0});
assert.deepEqual(positive.report.pendingUiCases,['S7-A-UI-PENDING']);assert.equal(positive.report.sprint7Acceptance,'PENDING');
assert.equal(positive.report.inventory.length,16);
const technical=run('technical',{},true);assert.equal(technical.status,0);assert.equal(technical.report.counts.pass,0);
const wrong=structuredClone(expected);wrong.cases[1].expected='0';
const mismatch=run('mismatch',{expectedFile:write('wrong-expected.json',wrong)});
assert.equal(mismatch.status,1);assert.equal(mismatch.report.counts.fail,1);
const bad=structuredClone(raw);for(const user of bad.tables.users)user.unknown_column='rejected';
const rollback=run('rollback',{rawFile:write('bad-raw.json',bad)},true);
assert.equal(rollback.status,1);assert.equal(rollback.report.fixtureTransaction,'ROLLED_BACK');
async function checkView(){
  const infoFile=path.join(directory,'view-info.private.json');
  const view=path.resolve(__dirname,'../../../scripts/sprint7-official-serve.cjs');
  const child=spawn(process.execPath,[view,path.join(positive.output,'access.private.json'),infoFile],{stdio:['ignore','pipe','pipe']});
  try{
    await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('exit',()=>reject(new Error('VIEW_DID_NOT_START')));child.once('error',reject);});
    const info=readPrivate(infoFile),token=info.actors.find(a=>a.id===owner).accessToken;
    const response=await fetch(info.origin+`/api/v1/courses/${course}/risk-students`,{headers:{authorization:'Bearer '+token}});
    assert.equal(response.status,200);assert.equal((await response.json()).generatedAt,'2026-11-09T12:00:00.000Z');
    assert.equal((await fetch(info.origin+'/api/v1/courses',{method:'POST'})).status,405);
  }finally{const exited=new Promise(resolve=>child.once('exit',resolve));child.kill('SIGTERM');await exited;}
  const invalid=readPrivate(path.join(positive.output,'access.private.json'));invalid.inventory[0].sha256='0'.repeat(64);
  const denied=spawnSync(process.execPath,[view,write('changed-inventory.private.json',invalid),path.join(directory,'refused-view.private.json')],{encoding:'utf8'});
  assert.equal(denied.status,1);
}
async function checkSourceBinding(){
  const changed=structuredClone(raw);changed.tables.courses[0].title='Replacement B must never be loaded under captured A';
  const captured=write('captured-raw.json',raw),replacement=write('replacement-raw.json',changed);
  const capturedHash=sha256(fs.readFileSync(captured)),replacementHash=sha256(fs.readFileSync(replacement));
  const boundA=run('captured-a',{rawFile:captured},false,[{target:captured,replacement}]);
  assert.equal(boundA.status,0);assert.equal(boundA.report.rawInputSha256,capturedHash);
  assert.equal(sha256(fs.readFileSync(captured)),replacementHash);
  const access=readPrivate(path.join(boundA.output,'access.private.json'));
  const {Pool}=require('../../../backend/node_modules/pg');
  const reader=new Pool({connectionString:access.databaseUrl,max:1,options:`-c search_path=${access.schema} -c default_transaction_read_only=on`});
  try{assert.equal((await reader.query('SELECT title FROM courses WHERE id=$1',[course])).rows[0].title,raw.tables.courses[0].title);}
  finally{await reader.end();}
  const rawA=write('mismatch-captured-raw.json',raw),rawB=write('mismatch-replacement-raw.json',changed);
  const oracleB=write('oracle-bound-to-b.json',{...expected,rawInputSha256:sha256(fs.readFileSync(rawB))});
  const rejected=run('reject-a-under-b',{rawFile:rawA,expectedFile:oracleB},false,[{target:rawA,replacement:rawB}]);
  assert.equal(rejected.status,1);assert.equal(fs.existsSync(rejected.output),false,'Raw mismatch must fail before output/schema/DB creation');
  const oracleA=write('captured-oracle.json',expected),changedExpected=structuredClone(expected);
  changedExpected.cases[0].expected=999;
  const oracleReplacement=write('replacement-oracle.json',changedExpected),expectedHash=sha256(fs.readFileSync(oracleA));
  const boundExpected=run('captured-expected',{expectedFile:oracleA},false,[{target:oracleA,replacement:oracleReplacement}]);
  assert.equal(boundExpected.status,0);assert.equal(boundExpected.report.sourceExpectedSha256,expectedHash);
  assert.notEqual(boundExpected.report.sourceExpectedSha256,sha256(fs.readFileSync(oracleA)));
}
checkView().then(checkSourceBinding).then(()=>{
  write('verification.json',{status:'PASS',scope:'AUTOMATED_RUNNER_INFRASTRUCTURE_ONLY',officialSprint7CasesPassed:0,
    checks:['new-schema loader and four real HTTP endpoints','fixed injected clock and null/zero exact comparison',
      'guest/student authorization','16-table READ ONLY before/after inventory','UI assertions kept pending',
      'technical mode reports zero official passes','numeric-string oracle mismatch fails','unknown column rolls fixture transaction back',
      'read-only UI view keeps fixed clock and denies POST','changed fixture inventory cannot start UI view',
      'raw path replacement keeps loaded A and hash A consistent','raw A with expected hash B is rejected before DB/output creation',
      'expected path replacement retains captured oracle and captured sourceExpectedSha256'],
    sourceSha256:sha256(fs.readFileSync(runner)),sprint7Acceptance:'PENDING'});
  console.log('RUNNER_INFRASTRUCTURE_PASS; 13 controls; no official Sprint 7 acceptance');
}).catch(()=>{console.error('RUNNER_INFRASTRUCTURE_FAILED (private input omitted)');process.exitCode=1;});
