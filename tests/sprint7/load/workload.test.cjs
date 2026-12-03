'use strict';
// Real workload functions, with only module imports/exports adapted for Node.
// Synthetic transport controls do not benchmark the application or bcrypt.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createHash} = require('node:crypto');
const current = fs.readFileSync(path.join(__dirname,'workload.js'),'utf8');
const before = fs.readFileSync(path.join(__dirname,'fixtures/workload-before-shared-array.js.txt'),'utf8');
const fixture = {schema:'s7_tu_unit', accounts:Array.from({length:1000},(_,i)=>({
  id:`user-${i}`,email:`user-${i}@example.test`,password:'UNIT_PRIVATE_VALUE_ONLY',role:i%10===0?'instructor':'student',
  courses:[0,1].map(n=>({id:`course-${i}-${n}`,lessonId:`lesson-${i}-${n}`,duration:120}))
}))};
function run(source, vus=100, edits={}) {
  const state={calls:[],sleeps:[],metrics:{},clock:180000,sharedCallbacks:0};
  const local = JSON.parse(JSON.stringify(fixture));
  if(edits.fixture)edits.fixture(local);
  const exec={vu:{idInTest:1,iterationInScenario:0},scenario:{startTime:0},test:{abort(code){throw Error(code);}}};
  const jwt=(id)=>'header.'+Buffer.from(JSON.stringify({sub:id,exp:(state.clock+(edits.shortToken?1000:900000))/1000})).toString('base64url')+'.signature';
  const response=(status,body)=>({status,timings:{duration:10},json:()=>body});
  const send=(method,url,body,params)=>{
    state.calls.push({method,url,body:body?JSON.parse(body):null,params:JSON.parse(JSON.stringify(params))});
    if(url.endsWith('/auth/login')) {
      const input=JSON.parse(body),account=local.accounts.find(a=>a.email===input.email);
      assert.equal(input.password,account.password);
      return response(200,{user:{id:edits.badLogin?'wrong-subject':account.id},accessToken:jwt(account.id)});
    }
    const key=params.tags.name.replace(/^setup_/,'');
    if(edits.blocked && key===edits.blocked)return response(404,{});
    const courseId=url.match(/\/courses\/([^/?]+)/)?.[1];
    const course=local.accounts.flatMap(a=>a.courses).find(c=>c.id===courseId);
    if(key==='my_courses')return response(200,{items:[{courseId:'one'}]});
    if(key==='course_progress_read')return response(200,{id:courseId,isEnrolled:true,modules:[{lessons:[{id:course.lessonId,progress:{percent:0}}]}]});
    if(key==='progress_write')return response(200,{percent:3,completed:false});
    if(key.startsWith('watch_'))return response(200,{sessionId:'one-session',sessionWatchSeconds:0});
    if(key==='analytics_basic')return response(200,{courseId,items:[],totalStudents:10});
    if(key==='analytics_overview')return response(200,{courseId,generatedAt:'2026-11-25T00:00:00.000Z',modules:[],scoreHistogram:{bins:[0,0,0,0,0]}});
    return response(200,{courseId,generatedAt:'2026-11-25T00:00:00.000Z',items:[],page:1,limit:20,total:0,summary:{}});
  };
  const Metric=class{constructor(name){this.name=name;state.metrics[name]=[];}add(value){state.metrics[this.name].push(value);}};
  const clock=class extends Date{constructor(...args){super(...(args.length?args:[state.clock]));}static now(){return state.clock;}};
  const math=Object.create(Math);math.random=()=>0.25;
  const context=vm.createContext({
    __ENV:{VUS:String(vus),BASE_URL:edits.remote?'https://remote.example':'http://127.0.0.1:3000',PRIVATE_FIXTURE:'/private/unit-fixture.json'},
    http:{post:(u,b,p)=>send('POST',u,b,p),get:(u,p)=>send('GET',u,null,p),request:send},exec,
    encoding:{b64decode:s=>Buffer.from(s,'base64url').toString()},
    sleep:n=>{state.sleeps.push(n);state.clock+=n*1000;},Trend:Metric,Rate:Metric,Counter:Metric,Date:clock,Math:math,
    SharedArray:class{constructor(name,callback){assert.equal(name,'s7-synthetic-accounts');state.sharedCallbacks++;const values=callback();return new Proxy(values,{get(target,key){return /^\d+$/.test(String(key))?JSON.parse(JSON.stringify(target[key])):Reflect.get(target,key);}});}},
    open:p=>{assert.equal(p,'/private/unit-fixture.json');return JSON.stringify(local);}
  });
  const script=source.replace(/^import .* from '[^']+';\r?$/gm,'')
    .replace('export const options','const options').replace('export function setup','function setup')
    .replace('export default function','function defaultVu')+'\nglobalThis.result={options,setup,defaultVu};';
  new vm.Script(script,{filename:'actual-workload-module.js'}).runInContext(context);
  return {state,exec,api:context.result,local};
}
const plain=v=>JSON.parse(JSON.stringify(v));
test('reference is the immutable pre-memory-change workload, not a second active runner',()=>{
  assert.equal(createHash('sha256').update(before).digest('hex'),'8be9f1ab6535ad9ca05ef2eb7bd394b21febcdf38a646a056448daa1499ac53a');
});
for(const vus of [100,1000])test(`preserves every option, auth/preflight request and student/instructor flow for ${vus} VUs`,()=>{
  const old=run(before,vus),now=run(current,vus);
  assert.deepEqual(plain(now.api.options),plain(old.api.options));
  const oldData=old.api.setup(),data=now.api.setup();
  assert.equal(now.state.sharedCallbacks,1);
  assert.deepEqual(now.state.calls,old.state.calls);
  assert.equal(now.state.calls.filter(c=>c.url.endsWith('/auth/login')).length,vus);
  assert.deepEqual(Object.keys(data),['tokens']);
  assert.equal(data.tokens.length,vus);
  assert.deepEqual(plain(data.tokens).map(t=>JSON.parse(Buffer.from(t.split(".")[1],"base64url")).sub),fixture.accounts.slice(0,vus).map(a=>a.id));
  assert.ok(!JSON.stringify(data).includes('UNIT_PRIVATE_VALUE_ONLY'));
  assert.ok(!JSON.stringify(data).includes('course-'));
  for(const [id,iteration]of[[1,0],[2,0],[2,1],[vus,0]]){
    old.exec.vu.idInTest=now.exec.vu.idInTest=id;
    old.exec.vu.iterationInScenario=now.exec.vu.iterationInScenario=iteration;
    old.state.clock=now.state.clock=180000;
    old.state.calls=[];now.state.calls=[];
    old.api.defaultVu(oldData);now.api.defaultVu(data);
    assert.deepEqual(now.state.calls,old.state.calls);
    const subject=JSON.parse(Buffer.from(data.tokens[id-1].split('.')[1],'base64url')).sub;
    assert.equal(subject,fixture.accounts[id-1].id);
  }
  assert.deepEqual(now.state.metrics,old.state.metrics);
  assert.ok(now.state.sleeps.every(n=>n===3));
  assert.deepEqual(now.local,fixture);
});
test('rejects small VU configurations, remote targets and wrong fixture size before transport',()=>{
  assert.throws(()=>run(current,10),/exactly VUS/);
  assert.throws(()=>run(current,100,{remote:true}),/LOCAL_ISOLATED/);
  assert.throws(()=>run(current,100,{fixture:f=>f.accounts.pop()}),/PRIVATE_TEST_FIXTURE/);
});
test('subject mismatch and token lifetime fail setup exactly as before',()=>{
  for(const source of [before,current])for(const [edit,message]of[[{badLogin:true},'INVALID_SETUP_LOGIN'],[{shortToken:true},'INVALID_TOKEN_LIFETIME']]){
    const v=run(source,100,edit);assert.throws(()=>v.api.setup(),new RegExp(message));
  }
});
test('missing advanced API remains blocked and may not be silently removed from workload',()=>{
  for(const source of[before,current]){const v=run(source,100,{blocked:'analytics_overview'});assert.throws(()=>v.api.setup(),/BLOCKED_API_NOT_IMPLEMENTED/);}
});
test('warmup/cooldown requests retain pacing but never become steady latency samples',()=>{
  for(const at of[1000,360000]){
    const v=run(current);const data=v.api.setup();v.exec.vu.idInTest=2;v.state.clock=at;v.api.defaultVu(data);
    assert.equal(v.state.metrics.s7_workload.length,0);
    assert.ok(v.state.calls.some(c=>c.params.tags.name==='watch_update'));
    assert.ok(v.state.sleeps.every(n=>n===3));
  }
});
test('wrapper delegates original data/options and records the actual scenario clock once per VU',()=>{
  const source=fs.readFileSync(path.join(__dirname,'monitored-workload.js'),'utf8');
  const options=Object.freeze({scenarios:{users:{vus:1000,duration:'390s'}},thresholds:{unchanged:['rate<0.01']}});
  const data={tokens:['synthetic']},calls=[],metrics={},sleeps=[];
  class Metric{constructor(name){this.name=name;metrics[name]=[];}add(value){metrics[this.name].push(value);}}
  const context=vm.createContext({officialOptions:options,officialSetup:()=>data,original:d=>{calls.push(d);return 'original-result';},
    Counter:Metric,Gauge:Metric,exec:{scenario:{startTime:1234567890123}},sleep:n=>sleeps.push(n)});
  const script=source.replace(/^import .* from '[^']+';\r?$/gm,'').replace('export const options','const options')
    .replace('export function setup','function setup').replace('export function teardown','function teardown')
    .replace('export default function','function defaultVu')+'\nglobalThis.api={options,setup,defaultVu,teardown};';
  new vm.Script(script).runInContext(context);
  assert.equal(context.api.options,options);assert.equal(context.api.setup(),data);
  assert.equal(context.api.defaultVu(data),'original-result');context.api.defaultVu(data);context.api.teardown();
  assert.deepEqual(calls,[data,data]);assert.deepEqual(metrics.s7_setup_complete,[1]);
  assert.deepEqual(metrics.s7_scenario_start_epoch_ms,[1234567890123]);assert.deepEqual(sleeps,[20]);
});
