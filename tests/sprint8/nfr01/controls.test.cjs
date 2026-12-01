'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {runWaves,evaluate,percentile}=require('./engine.cjs');
const {buildPlan,profiles,requestFor,validResponse,CONCURRENCY,MEASURED_WAVES}=require('./plan.cjs');
const {aggregate}=require('./aggregate.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
test('Aggregator refuses configuration drift and duplicate profiles',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nfr01-control-'));
 const r={kind:'NFR01_PROFILE_RUN_V1',profile:'catalog',replica:1,result:'INVALID_SETUP_OR_CAPTURE',source:{checkoutSha:'a',runtimeSha256:'b',toolingSha256:'c'},fixtureFingerprint:'d',protocol:{concurrency:500},sut:{node:'v22',postgres:'14',pool:{max:5}}};
 try{fs.writeFileSync(path.join(dir,'a.json'),JSON.stringify(r));fs.writeFileSync(path.join(dir,'b.json'),JSON.stringify({...r,profile:'login',sut:{...r.sut,pool:{max:6}}}));
  assert.throws(()=>aggregate([path.join(dir,'a.json'),path.join(dir,'b.json')]),/SOURCE_OR_CONFIG_DRIFT/);
  assert.throws(()=>aggregate([path.join(dir,'a.json'),path.join(dir,'a.json')]),/REPORT_IDENTITY/);
 }finally{for(const n of ['a.json','b.json'])fs.unlinkSync(path.join(dir,n));fs.rmdirSync(dir);}
});
test('Incomplete campaign never becomes full NFR-01 acceptance',()=>{const r=aggregate([]);assert.equal(r.missing.length,57);assert.equal(r.allProfileMetricsPass,false);assert.equal(r.fullNfr01Accepted,false);});
test('P95 strict boundary; failures and sparse/no concurrency cannot become PASS',()=>{
 const waves=[{requests:500,wirePeak:500,overlapAtTargetMs:1}];
 const samples=Array.from({length:100},()=>({elapsedMs:499,ok:true}));
 assert.equal(evaluate(samples,waves,500).latencyGate,'PASS');
 samples[94].elapsedMs=500;samples[95].elapsedMs=500;samples[96].elapsedMs=500;samples[97].elapsedMs=500;samples[98].elapsedMs=500;samples[99].elapsedMs=500;
 assert.equal(percentile(samples.map(s=>s.elapsedMs)),500);assert.equal(evaluate(samples,waves,500).latencyGate,'FAIL');
 samples[0].ok=false;assert.equal(evaluate(samples,waves,500).correctnessGate,'FAIL');
 assert.equal(evaluate(samples,[{requests:500,wirePeak:499,overlapAtTargetMs:0}],500).result,'INVALID');
 assert.equal(evaluate([],waves,500).latencyGate,'FAIL');
});
test('Deterministic dataset isolates all 500 enrollment/quiz writes in every wave',()=>{
 const p=buildPlan(),q=buildPlan();assert.equal(p.fingerprint,q.fingerprint);assert.equal(Object.keys(profiles).length,19);assert.equal(p.matrix.length,MEASURED_WAVES+1);
 const enrollmentKeys=new Set(),submissions=new Set(),quizzes=new Set();
 for(const wave of p.matrix){assert.equal(wave.length,CONCURRENCY);for(const r of wave){
  const key=r.studentId+'/'+r.enrollCourseId;assert.ok(!enrollmentKeys.has(key));enrollmentKeys.add(key);
  assert.ok(!submissions.has(r.submissionId));submissions.add(r.submissionId);quizzes.add(r.startQuizId+'/'+r.studentId);
  assert.equal(p.tables.enrollments.some(e=>e.student_id===r.studentId&&e.course_id===r.enrollCourseId),false);
 }}
 assert.equal(submissions.size,10500);assert.equal(quizzes.size,10500);
 const accounts=p.accounts.map(a=>({...a,password:'synthetic-only'}));
 for(const [key,[method,,status]]of Object.entries(profiles)){const r=requestFor(key,p.matrix[0][0],0,0,accounts);assert.equal(r.method,method);assert.equal(r.status,status);assert.ok(r.path.startsWith('/api/v1/'));assert.ok(!r.path.includes('{'));}
 assert.equal(validResponse('quiz_start',{status:'in_progress',attemptNo:2}),false);
 assert.equal(validResponse('quiz_submit',{status:'submitted',score:100,passed:false}),false);
});
test('New read profiles bind owner targets to actual enrollments and reject a fast wrong-subject response',()=>{
 const p=buildPlan(),accounts=p.accounts.map(a=>({...a,password:'synthetic-only'}));
 const courseById=new Map(p.tables.courses.map(c=>[c.id,c]));
 const enrollments=new Set(p.tables.enrollments.filter(e=>['active','completed'].includes(e.status)).map(e=>e.course_id+'/'+e.student_id));
 for(const row of p.matrix[0]){
  assert.equal(courseById.get(row.teacherCourseId).instructor_id,row.instructorId);
  assert.ok(enrollments.has(row.teacherCourseId+'/'+row.ownerStudentId));
  assert.ok(enrollments.has(row.courseId+'/'+row.studentId));
 }
 const row=p.matrix[0][0],owner=requestFor('course_progress_owner',row,0,0,accounts);
 assert.equal(owner.actorId,row.instructorId);assert.ok(owner.path.includes(row.teacherCourseId));assert.ok(owner.path.endsWith('studentId='+row.ownerStudentId));
 const body={courseId:row.teacherCourseId,studentId:row.ownerStudentId,enrollmentStatus:'active',courseProgress:{requiredLessons:2,completedLessons:1,percent:50,completed:false}};
 assert.equal(validResponse('course_progress_owner',body,owner),true);
 assert.equal(validResponse('course_progress_owner',{...body,studentId:row.instructorId},owner),false);
 assert.equal(validResponse('course_progress_owner',{...body,courseProgress:{...body.courseProgress,percent:100}},owner),false);
 assert.equal(validResponse('course_progress_owner',body),false);
 const lesson=requestFor('lesson_read_student',row,0,0,accounts);
 const read={courseId:row.courseId,lesson:{id:row.lessonId,type:'video',videoStatus:'ready',videoAsset:{lessonId:row.lessonId,status:'ready',duration:600,storageUrl:'https://media.example.test/test.mp4'},progress:null}};
 assert.equal(validResponse('lesson_read_student',read,lesson),true);
 assert.equal(validResponse('lesson_read_student',{...read,lesson:{...read.lesson,contentUrl:'https://legacy.test'}},lesson),false);
 assert.equal(validResponse('lesson_read_student',{...read,courseId:'00000000-0000-4000-8000-000000000000'},lesson),false);
 assert.equal(validResponse('lesson_read_student',{...read,lesson:{...read.lesson,progress:{percent:-1,completed:false,lastPosition:0}}},lesson),false);
 assert.equal(validResponse('lesson_read_student',{...read,lesson:{...read.lesson,progress:{percent:50,completed:false,lastPosition:-1}}},lesson),false);
});
test('Real transport control reaches 500 overlapping requests; mock server is never product evidence',async()=>{
 let pending=[],active=0,peak=0;
 const server=http.createServer((req,res)=>{active++;peak=Math.max(peak,active);pending.push(res);if(pending.length===500){for(const r of pending)r.end('{"ok":true}');pending=[];}res.on('finish',()=>active--);});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const result=await runWaves({baseUrl:`http://127.0.0.1:${server.address().port}`,concurrency:500,timeoutMs:5000,requestsByWave:[Array.from({length:500},()=>({method:'GET',path:'/api/v1/control',status:200}))],validate:b=>b?.ok===true});
  assert.equal(peak,500);assert.equal(result.waves[0].wirePeak,500);assert.ok(result.waves[0].overlapAtTargetMs>0);assert.equal(result.samples.length,500);assert.ok(result.samples.every(s=>s.ok));
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
test('Deadline, wrong status, aborted body and remote URLs fail closed',async()=>{
 const server=http.createServer((req,res)=>{if(req.url.endsWith('/hang'))return;if(req.url.endsWith('/abort')){res.writeHead(200);res.write('{');res.socket.destroy();return;}res.writeHead(503);res.end('{"ok":true}');});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const r=await runWaves({baseUrl:`http://127.0.0.1:${server.address().port}`,concurrency:3,timeoutMs:100,requestsByWave:[['hang','wrong','abort'].map(k=>({method:'GET',path:'/api/v1/'+k,status:200}))],validate:()=>true});
  assert.equal(r.samples.filter(s=>s.ok).length,0);assert.ok(r.samples.some(s=>s.error==='DEADLINE_EXCEEDED'));
  await assert.rejects(runWaves({baseUrl:'http://example.test',requestsByWave:[],concurrency:500}),/LOOPBACK/);
  await assert.rejects(runWaves({baseUrl:`http://127.0.0.1:${server.address().port}`,requestsByWave:[[{path:'http://example.test',method:'GET'}]],concurrency:1}),/ROUTE/);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
