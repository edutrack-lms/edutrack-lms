'use strict';
const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const { randomBytes, createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const { privateDirectory, readState, composeSettings, assertLocalDocker } = require('./local/control.cjs');
const { assertSafeDto } = require('./lib/sprint7-probe-validation.cjs');
async function main() {
  const [privatePath, output, mode, ...extra] = process.argv.slice(2);
  if (!output || extra.length || (mode && mode !== '--disabled')) throw new Error('LOCAL_SMOKE_USAGE');
  const root = path.resolve(__dirname, '..'), directory = privateDirectory(privatePath, root), state = readState(directory, root);
  if (state.advancedEnabled === (mode === '--disabled')) throw new Error('LOCAL_FLAG_STATE_MISMATCH');
  assertLocalDocker();
  const base = `http://127.0.0.1:${state.port}`, password = fs.readFileSync(path.join(directory, 'demo_password'), 'utf8').trim();
  const report = { version:1, source:'CONTRACT_TECHNICAL_SMOKE_NOT_OFFICIAL_EXPECTED', origin:base,
    checkoutSha:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
    trackedDirty:Boolean(execFileSync('git',['-c','core.fsmonitor=false','status','--porcelain','--untracked-files=no'],{cwd:root,encoding:'utf8'}).trim()),
    advancedEnabled:state.advancedEnabled, checks:[] };
  fs.writeFileSync(output, '', { flag:'wx', mode:0o600 });
  const record = (id, action, actual) => report.checks.push({ id, action, status:'PASS', ...actual });
  async function request(route, { token, method='GET', body, status=200 } = {}) {
    const response = await fetch(base + '/api/v1' + route, { method, headers: { ...(token ? {authorization:'Bearer '+token} : {}),
      ...(body === undefined ? {} : {'content-type':'application/json'}) }, ...(body === undefined ? {} : {body:JSON.stringify(body)}),
      signal:AbortSignal.timeout(20000), redirect:'error' });
    assert.equal(response.status,status,`${method} ${route}: expected ${status}, actual ${response.status}`);
    return response.status === 204 ? null : response.json();
  }
  const login = async email => (await request('/auth/login',{method:'POST',body:{email,password}})).accessToken;
  try {
    assert.equal((await fetch(base+'/health')).status,200);
    assert.match(await (await fetch(base+'/login')).text(),/<div id="root">/);
    record('LOCAL-01','Frontend SPA and proxied Backend/DB health',{});
    const media = await fetch(base+'/fixtures/lesson-120s.mp4', {headers:{range:'bytes=0-31'}});
    assert.equal(media.status,206); assert.equal((await media.arrayBuffer()).byteLength,32);
    const full = Buffer.from(await (await fetch(base+'/fixtures/lesson-120s.mp4')).arrayBuffer());
    assert.equal(createHash('sha256').update(full).digest('hex'),createHash('sha256').update(fs.readFileSync(path.join(root,'tests/fixtures/lesson-120s.mp4'))).digest('hex'));
    record('LOCAL-02','Same-origin media has range support and matches committed fixture bytes',{});
    const owner = await login('s5.demo.instructor@example.test'), admin = await login('s5.demo.admin@example.test'),
      other = await login('s7.local.other-instructor@example.test');
    if (mode === '--disabled') {
      const { buildFixture } = require('./lib/sprint5-demo-data.js');
      const courseId = buildFixture(base+'/fixtures/lesson-120s.mp4',120).courseId;
      const student = await login('s5.demo.new@example.test');
      for (const route of ['analytics/overview','analytics/videos','analytics/quizzes','risk-students']) {
        const url = `/courses/${courseId}/${route}`;
        assert.equal((await request(url,{token:owner,status:503})).code,'ADVANCED_ANALYTICS_DISABLED');
        assert.equal((await request(url,{token:admin,status:503})).code,'ADVANCED_ANALYTICS_DISABLED');
        await request(url,{token:other,status:403}); await request(url,{token:student,status:403}); await request(url,{status:401});
      }
      await request(`/courses/${courseId}/analytics`,{token:owner});
      record('LOCAL-09','Feature off preserves basic Analytics; auth/ownership precede 503',{endpoints:4});
    } else {
      const tag = randomBytes(5).toString('hex'), email = `s7.ac11.${tag}@example.test`;
      await request('/auth/register',{method:'POST',status:201,body:{name:'AC11 student '+tag,email,password}});
      const student = await login(email);
      const course = await request('/courses',{method:'POST',token:owner,status:201,body:{title:'AC11 flow '+tag,description:'Dedicated local technical flow',category:'local-test'}});
      const module = await request(`/courses/${course.id}/modules`,{method:'POST',token:owner,status:201,body:{title:'AC11 module',orderIndex:0}});
      const video = await request(`/courses/modules/${module.id}/lessons`,{method:'POST',token:owner,status:201,
        body:{title:'AC11 video',type:'video',required:true,orderIndex:0,videoAsset:{storageUrl:base+'/fixtures/lesson-120s.mp4',duration:120}}});
      const settings = composeSettings(directory, root, state);
      execFileSync('docker',[...settings.args,'exec','-T','backend','node','scripts/local/review-video.cjs',video.id],
        {cwd:root,env:settings.env,stdio:['ignore','pipe','pipe']});
      const lesson = await request(`/courses/modules/${module.id}/lessons`,{method:'POST',token:owner,status:201,
        body:{title:'AC11 quiz',type:'quiz',required:true,orderIndex:1}});
      const quiz = await request(`/lessons/${lesson.id}/quiz`,{method:'POST',token:owner,status:201,
        body:{title:'AC11 question',maxAttempts:3,questions:[{text:'2 + 2 = ?',type:'single',points:1,options:[{text:'4',isCorrect:true},{text:'5',isCorrect:false}]}]}});
      await request(`/quizzes/${quiz.id}/publish`,{method:'POST',token:owner});
      await request(`/courses/${course.id}`,{method:'PATCH',token:owner,body:{status:'published'}});
      await request(`/courses/${course.id}/enroll`,{method:'POST',token:student,status:201});
      const progress = await request(`/lessons/${video.id}/progress`,{method:'POST',token:student,body:{watchedSeconds:24}});
      assert.equal(progress.lastPosition,24);
      const detail = await request('/courses/'+course.id,{token:student});
      assert.equal(detail.modules[0].lessons.find(l=>l.id===video.id).progress.lastPosition,24);
      record('LOCAL-03','Author/create/publish, register/enroll, video progress persists for resume',{courseId:course.id});
      const completed = await request(`/lessons/${video.id}/progress`,{method:'POST',token:student,body:{watchedSeconds:108}});
      assert.equal(completed.completed,true);
      const attempt = await request(`/quizzes/${quiz.id}/attempts`,{method:'POST',token:student,status:201});
      const answers = quiz.questions.map(q=>({questionId:q.id,selectedOptionIds:q.options.filter(o=>o.isCorrect).map(o=>o.id)}));
      const result = await request(`/submissions/${attempt.id}/submit`,{method:'POST',token:student,body:{answers}});
      assert.equal(result.score,100); assert.equal(result.passed,true);
      record('LOCAL-04','Quiz start/submit/result and video completion through public APIs',{score:result.score});
      const overview = await request(`/courses/${course.id}/analytics/overview`,{token:owner});
      assertSafeDto(overview); assert.equal(overview.eligibleStudents,1);
      assert.equal(overview.modules[0].completedStudents,1); assert.equal(overview.modules[0].completionRate,100);
      assert.equal(overview.scoreHistogram.sampleCount,1);
      record('LOCAL-05','Progress/quiz activity is reflected by overview',{completionRate:100,sampleCount:1});
      for (const route of ['analytics/overview','analytics/videos','analytics/quizzes','risk-students']) {
        const url = `/courses/${course.id}/${route}`;
        assertSafeDto(await request(url,{token:owner})); assertSafeDto(await request(url,{token:admin}));
        await request(url,{token:other,status:403}); await request(url,{token:student,status:403}); await request(url,{status:401});
      }
      record('LOCAL-06','Owner/admin allowed; other instructor/student/guest rejected across four GETs',{});
      report.created = {courseId:course.id,videoLessonId:video.id,quizId:quiz.id,studentEmail:email};
    }
    report.status = 'PASS';
  } catch {
    report.status = 'FAIL'; report.failure='LOCAL_FLOW_ASSERTION_FAILED (payloads/credentials omitted)';
    process.exitCode=1;
  } finally {
    report.counts={pass:report.checks.length,fail:report.status==='FAIL'?1:0};
    report.limitations=['Technical fixture/API flow; not Linh official S7-A/B/C/D or full QA #47 acceptance.',
      'POST progress inputs are a synthetic API check, not real playback telemetry.'];
    fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n',{mode:0o600});
    console.log(JSON.stringify({status:report.status,counts:report.counts,report:output}));
  }
}
main().catch(()=>{console.error('LOCAL_SMOKE_FAILED (private values omitted)');process.exitCode=1;});
