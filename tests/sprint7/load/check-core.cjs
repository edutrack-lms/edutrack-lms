// Small harness prerequisite check; never evidence of full load or S7 feature acceptance.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
async function main() {
  const [file,base] = process.argv.slice(2), input=fs.realpathSync(file);
  if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base) || (fs.statSync(input).mode&0o077) || input.startsWith(path.resolve(__dirname,'../../..')+path.sep)) throw new Error('PRIVATE_LOCAL_TEST_REQUIRED');
  const cfg = JSON.parse(fs.readFileSync(input,'utf8'));
  if (!/^s7_tu_/.test(cfg.schema)) throw new Error('ISOLATED_FIXTURE_REQUIRED');
  async function request(method,route,body,token) {
    const r = await fetch(base+'/api/v1'+route,{method,redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});
    const data = await r.json();assert.ok(r.status>=200 && r.status<300,`HTTP ${r.status} for local core prerequisite`);return data;
  }
  const student=cfg.accounts.find(a=>a.role==='student'),teacher=cfg.accounts.find(a=>a.role==='instructor');
  async function login(a) {const b=await request('POST','/auth/login',{email:a.email,password:a.password});assert.equal(b.user.id,a.id);return b.accessToken;}
  const token=await login(student),course=student.courses[0];
  const mine=await request('GET','/me/courses',null,token);assert.ok(mine.items.some(c=>c.id===course.id));
  const detail=await request('GET','/courses/'+course.id,null,token);
  assert.equal(detail.isEnrolled,true);assert.ok(detail.modules.some(m=>m.lessons.some(l=>l.id===course.lessonId && l.progress)));
  const route=`/lessons/${course.lessonId}/watch-sessions`,sessionId=randomUUID();
  const started=await request('POST',route,{sessionId},token);assert.equal(started.sessionWatchSeconds,0);
  const ack=Date.now();await new Promise(resolve=>setTimeout(resolve,3100));
  const counter=Math.floor((Date.now()-ack)/10)/100;
  const progress=await request('POST',`/lessons/${course.lessonId}/progress`,{watchedSeconds:3},token);assert.ok(Number.isFinite(progress.percent));
  const body={sessionWatchSeconds:counter,currentTime:Math.floor(counter),ended:true};
  const first=await request('PUT',route+'/'+sessionId,body,token);
  const retry=await request('PUT',route+'/'+sessionId,body,token);assert.equal(retry.sessionWatchSeconds,first.sessionWatchSeconds);assert.equal(first.sessionWatchSeconds,counter);
  const teacherToken=await login(teacher),owned=teacher.courses[0];
  const analytics=await request('GET',`/courses/${owned.id}/analytics`,null,teacherToken);assert.equal(analytics.courseId,owned.id);assert.ok(Number.isFinite(analytics.totalStudents));
  console.log(JSON.stringify({status:'CORE_HARNESS_PREREQUISITES_PASS',scope:'single student/instructor; login, My Courses, course detail progress, POST progress, watch start/update/retry, basic analytics',fixtureNowMutated:true,fullLoad:false,sprint7FeaturesTested:false}));
}
main().catch(()=>{console.error('CORE_PREREQUISITE_FAILED; no response bodies or credentials printed.');process.exitCode=1;});
