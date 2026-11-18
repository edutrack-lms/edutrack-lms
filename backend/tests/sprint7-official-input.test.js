const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const {validateInput,validateDatabase,requestPath,sha256}=require('../../scripts/lib/sprint7-official-input.cjs');
const id='11111111-1111-4111-8111-111111111111',course='22222222-2222-4222-8222-222222222222';
function fixture() {
  const raw={version:1,kind:'SPRINT7_RAW_ROWS',author:'synthetic test author',independentFromImplementation:true,
    asOf:'2026-11-08T00:00:00Z',datasets:['S7-A'],tables:{users:[{id,role:'instructor'}],courses:[{id:course,instructor_id:id}]},
    requests:[{id:'S7-A-OVERVIEW',dataset:'S7-A',endpoint:'overview',courseId:course,actorId:id}]};
  const bytes=Buffer.from(JSON.stringify(raw));
  const expected={version:1,kind:'INDEPENDENT_SPRINT7_EXPECTED',author:'synthetic unit-test author',independentFromImplementation:true,
    rawInputSha256:sha256(bytes),asOf:raw.asOf,
    cases:[{id:'S7-A-EMPTY-API',dataset:'S7-A',channel:'api',pointer:'/api/S7-A-OVERVIEW/body/eligibleStudents',expected:0}]};
  return {raw,bytes,expected,options:{productSha:'a'.repeat(40)}};
}
test('intake binds expected to exact raw bytes and fixed clock before any DB access',()=>{
  const f=fixture(); assert.equal(validateInput(f.raw,f.bytes,f.expected,f.options).rawInputSha256,sha256(f.bytes));
  assert.throws(()=>validateInput(f.raw,Buffer.from(f.bytes+'\n'),f.expected,f.options));
  f.expected.asOf='2026-11-09T00:00:00Z'; assert.throws(()=>validateInput(f.raw,f.bytes,f.expected,f.options));
});
test('technical input requires explicit mode; format examples cannot masquerade as independent expected',()=>{
  const f=fixture(); f.raw.independentFromImplementation=false;
  assert.throws(()=>validateInput(f.raw,f.bytes,f.expected,f.options));
  assert.equal(validateInput(f.raw,f.bytes,null,{...f.options,technical:true}).technical,true);
  f.raw.kind='FORMAT_EXAMPLE_NOT_OFFICIAL'; assert.throws(()=>validateInput(f.raw,f.bytes,null,{...f.options,technical:true}));
});
test('raw SQL identifiers, inconsistent row columns, duplicate IDs and unknown actors are refused',()=>{
  for (const change of [f=>{f.raw.tables['users; DROP TABLE users']=[];},
    f=>{f.raw.tables.users[0]['x);--']=1;},f=>{f.raw.tables.users.push({id:course});},
    f=>{f.raw.tables.users.push({...f.raw.tables.users[0]});},f=>{f.raw.requests[0].actorId=course;}]){
    const f=fixture();change(f);assert.throws(()=>validateInput(f.raw,f.bytes,f.expected,f.options));
  }
});
test('requests are restricted to four GET routes, declared datasets and bounded encoded query pairs',()=>{
  for (const change of [f=>{f.raw.requests[0].endpoint='../../auth/login';},f=>{f.raw.requests[0].dataset='S7-D';},
    f=>{f.raw.requests[0].method='POST';},f=>{f.raw.requests[0].query=[['page']];},
    f=>{f.raw.requests.push({...f.raw.requests[0]});}]){
    const f=fixture();change(f);assert.throws(()=>validateInput(f.raw,f.bytes,f.expected,f.options));
  }
  const f=fixture();f.raw.requests[0].query=[['page','1'],['page',"2&role=admin" ]];
  assert.equal(requestPath(f.raw.requests[0]),`/api/v1/courses/${course}/analytics/overview?page=1&page=2%26role%3Dadmin`);
});
test('impossible dates and undeclared oracle datasets are rejected; UI assertions remain pending',()=>{
  const f=fixture();f.raw.asOf='2026-02-30T00:00:00Z';assert.throws(()=>validateInput(f.raw,f.bytes,f.expected,f.options));
  const g=fixture();g.expected.cases.push({...g.expected.cases[0],id:'S7-A-UI',channel:'ui'});
  assert.deepEqual(validateInput(g.raw,g.bytes,g.expected,g.options).pendingUiCases,['S7-A-UI']);
  g.expected.cases=[g.expected.cases[1]];assert.throws(()=>validateInput(g.raw,g.bytes,g.expected,g.options));
});
test('shared/remote database names, URI overrides and fragments cannot reach the loader',()=>{
  assert.equal(validateDatabase('postgres://u:p@127.0.0.1:5547/edutrack_s7_official_test').hostname,'127.0.0.1');
  for (const uri of ['postgres://u:p@example.com/edutrack_s7_official_test','postgres://u:p@localhost/shared_test',
    'postgres://u:p@localhost/edutrack_s7_official_test?host=remote','postgres://u:p@localhost/edutrack_s7_official_test#x'])
    assert.throws(()=>validateDatabase(uri));
});
test('CLI missing expected produces zero-pass PENDING without reading raw or opening a DB',()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'s7-official-guard-'));fs.chmodSync(temp,0o700);
  try {
    const cfg=path.join(temp,'config.json'),out=path.join(temp,'pending');
    fs.writeFileSync(cfg,JSON.stringify({expectedFile:path.join(temp,'absent.json'),rawFile:'/absent/raw',databaseUrl:'PRIVATE_SENTINEL_NOT_A_URI'}),{mode:0o600});
    const run=spawnSync(process.execPath,[path.resolve(__dirname,'../../scripts/sprint7-official-qa.cjs'),cfg,out],{encoding:'utf8'});
    assert.equal(run.status,2);assert.equal((run.stdout+run.stderr).includes('PRIVATE_SENTINEL'),false);
    const report=JSON.parse(fs.readFileSync(path.join(out,'comparison.json')));
    assert.equal(report.status,'PENDING_EXPECTED');assert.deepEqual(report.counts,{pass:0,fail:0});
    const second=spawnSync(process.execPath,[path.resolve(__dirname,'../../scripts/sprint7-official-qa.cjs'),cfg,out],{encoding:'utf8'});
    assert.equal(second.status,1);assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out,'comparison.json'))),report);
  } finally {fs.rmSync(temp,{recursive:true,force:true});}
});
