'use strict';
// Real Mac target acceptance. Never intercept API responses or reset the database.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {createHash, randomBytes} = require('node:crypto');
const {isDeepStrictEqual} = require('node:util');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const {privateFile} = require('../../scripts/lib/private-file.cjs');
function validateConfig(c) {
  assert.equal(process.platform, 'darwin', 'MAC_TARGET_REQUIRED');
  assert.equal(c.origin, 'http://127.0.0.1:5174', 'EXPLICIT_DEMO_ORIGIN_REQUIRED');
  assert.match(c.applicationSha, /^[a-f0-9]{40}$/);
  assert.match(c.manifestSha256, /^[a-f0-9]{64}$/);
  assert.match(c.project, /^edutrack-release-mac-[a-z0-9-]+$/);
  for (const key of ['courseId', 'videoLessonId', 'quizLessonId', 'quizId']) assert.match(c[key], /^[a-f0-9-]{36}$/);
  for (const key of ['credentialFile', 'stateFile', 'gateFile']) privateFile(c[key]);
  return c;
}
function witness(c) {
  const state = JSON.parse(fs.readFileSync(c.stateFile));
  const gate = JSON.parse(fs.readFileSync(c.gateFile));
  const active = state.activeRelease;
  assert.equal(active.releaseSha, c.applicationSha);
  assert.equal(active.manifestSha256, c.manifestSha256);
  assert.equal(gate.gate50Approved, true);
  assert.equal(gate.manifestSha256, c.manifestSha256);
  assert.equal(gate.releaseSha, c.applicationSha);
  const containers = {};
  for (const name of ['frontend', 'backend', 'database']) {
    const v = JSON.parse(execFileSync('docker', ['inspect', c.project + '-' + name + '-1'], {encoding:'utf8', stdio:['ignore','pipe','pipe'], timeout:20000}))[0];
    assert.equal(v.State.Running, true);
    assert.equal(v.Config.Labels['com.docker.compose.project'], c.project);
    assert.equal(v.State.Health.Status, 'healthy');
    if (name !== 'database') assert.equal(v.Image, active[name + 'LoadedStoreId']);
    containers[name] = {id:v.Id, imageId:v.Image, startedAt:v.State.StartedAt};
  }
  return {applicationSha:active.releaseSha, manifestSha256:active.manifestSha256, containers};
}
async function run(config, output) {
  const c = validateConfig(config);
  assert.ok(path.isAbsolute(output) && !fs.existsSync(output), 'NEW_ABSOLUTE_OUTPUT_REQUIRED');
  const before = witness(c);
  fs.mkdirSync(output, {recursive:true});
  const password = fs.readFileSync(c.credentialFile, 'utf8').trim();
  assert.ok(password.length >= 16 && Buffer.byteLength(password) <= 72);
  const report = {kind:'REAL_MAC_FINAL_TARGET_BROWSER', startedAt:new Date().toISOString(), origin:c.origin, before,
    runnerSha256:sha(fs.readFileSync(__filename)), checks:[], pageErrors:[], unexpectedHttp:[],
    mockedResponses:0, databaseReset:false, mutations:'New marked QA students only; existing outsider reserved',
    humanAudibility:'PENDING_HUMAN_LISTENING', fullSprintPass:false, nfr01:'FAIL', nfr05:'NOT_EVALUATED'};
  const tokens = new Map(), actors = {}, contexts = new Set();
  let stage = 'intake', browser;
  const check = (id, expected, actual) => {
    const result = isDeepStrictEqual(expected, actual) ? 'PASS' : 'FAIL';
    report.checks.push({id, expected, actual, result});
    console.log(result + ' ' + id);
    assert.equal(result, 'PASS', id);
  };
  const request = async (actor, method, route, body, expected = 200) => {
    const r = await fetch(c.origin + '/api/v1' + route, {method, redirect:'error', signal:AbortSignal.timeout(15000),
      headers:{'content-type':'application/json', ...(actor ? {authorization:'Bearer ' + tokens.get(actor)} : {})},
      ...(body === undefined ? {} : {body:JSON.stringify(body)})});
    assert.equal(r.status, expected, 'API_STATUS_' + method + '_' + route);
    return r.status === 204 ? null : r.json();
  };
  async function login(actor, email) {
    const s = await request(null, 'POST', '/auth/login', {email,password});
    tokens.set(actor,s.accessToken); actors[actor] = s.user;
    const me = await request(actor,'GET','/auth/me');
    assert.equal(me.id,s.user.id); assert.equal(me.role,s.user.role);
  }
  async function contextFor(actor, width=1440) {
    const ctx = await browser.newContext({baseURL:c.origin, viewport:{width,height:950}}); contexts.add(ctx);
    ctx.on('page', p => {
      p.on('pageerror', e => report.pageErrors.push({type:e.name}));
      p.on('response', r => {
        const u = new URL(r.url());
        if (u.origin===c.origin && u.pathname.startsWith('/api/v1/') && r.status()>=500) report.unexpectedHttp.push({method:r.request().method(),path:u.pathname,status:r.status()});
      });
    });
    const page = await ctx.newPage();
    if (actor) {
      await page.goto('/login');
      await page.getByLabel('Địa chỉ Email',{exact:true}).fill(actors[actor].email);
      await page.getByLabel('Mật khẩu',{exact:true}).fill(password);
      await page.getByRole('button',{name:'Đăng nhập hệ thống'}).click();
      await page.waitForURL('**/' + actors[actor].role + '/dashboard');
    }
    return {ctx,page};
  }
  async function close(ctx) { await ctx.close(); contexts.delete(ctx); }
  async function shot(page, name) { await page.screenshot({path:path.join(output,name+'.jpg'),type:'jpeg',quality:70,fullPage:true,animations:'disabled'}); }
  async function layout(page,id) {
    await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+1,null,{timeout:10000});
    const d=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));
    check(id,true,d.scroll<=d.width+1);
  }
  try {
    await login('instructor','s5.demo.instructor@example.test');
    await login('admin','s5.demo.admin@example.test');
    await login('other','s7.local.other-instructor@example.test');
    await login('outsider','s5.demo.outsider@example.test');
    check('REAL_ROLES',['instructor','admin','instructor','student'],['instructor','admin','other','outsider'].map(a=>actors[a].role));
    const course = await request('instructor','GET','/courses/'+c.courseId);
    const lessons=course.modules.flatMap(m=>m.lessons), videoLesson=lessons.find(l=>l.id===c.videoLessonId), quizLesson=lessons.find(l=>l.id===c.quizLessonId);
    assert.equal(videoLesson.videoStatus,'ready'); assert.equal(videoLesson.videoAsset.duration,120);
    assert.equal(quizLesson.quizId,c.quizId); assert.equal(quizLesson.quizStatus,'published');
    const quiz = await request('instructor','GET','/quizzes/'+c.quizId);
    // Expected comes from this fixture, never another campaign's 3+2 point quiz.
    assert.deepEqual(quiz.questions.map(q=>q.points),[1,1]);
    check('OUTSIDER_FRESH_BEFORE',false,(await request('outsider','GET','/courses/'+c.courseId)).isEnrolled);
    const {chromium} = require('playwright');
    browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:false});
    report.browser={name:'Google Chrome',version:browser.version(),headless:false,os:process.platform};
    const prior = c.resumeFromReport ? JSON.parse(fs.readFileSync(c.resumeFromReport)) : null;
    if (prior) {
      assert.match(c.resumeReportSha256, /^[a-f0-9]{64}$/);
      assert.equal(sha(fs.readFileSync(c.resumeFromReport)), c.resumeReportSha256);
      assert.deepEqual(prior.before, before);
      assert.equal(prior.checks.length, 17);
      for (const id of ['QUIZ_PASS','FAILED_RETAKE_STICKY',...[360,375,768,1440,1920].flatMap(w=>['ENROLL_'+w,'STUDENT_LAYOUT_'+w])]) assert.ok(prior.checks.some(x=>x.id===id && x.result==='PASS'));
      assert.equal(prior.before.applicationSha, c.applicationSha);
      assert.equal(prior.before.manifestSha256, c.manifestSha256);
      assert.equal(prior.failure.stage, 'video-play-pause-resume');
      assert.equal(prior.failure.type, 'TimeoutError');
      assert.ok(prior.checks.every(x=>x.result==='PASS'));
      report.priorExecution = {sha256:sha(fs.readFileSync(c.resumeFromReport)), runnerSha256:prior.runnerSha256, checks:prior.checks};
    }
    const suffix=prior ? prior.qaMarker.slice(7) : randomBytes(5).toString('hex'); report.qaMarker='mac-qa-'+suffix;
    report.qaActors=prior ? prior.qaActors : [];
    if (prior) await login('qa375','s8.mac.'+suffix+'.375@demo.example.test');
    if (!prior) for (const width of [360,375,768,1440,1920]) {
      stage='enroll-'+width;
      const actor='qa'+width,email='s8.mac.'+suffix+'.'+width+'@demo.example.test';
      const u=await request(null,'POST','/auth/register',{name:'Mac QA '+width+' '+suffix,email,password},201);
      report.qaActors.push({id:u.user.id,width}); await login(actor,email);
      const {ctx,page}=await contextFor(actor,width);
      try {
        // Guest return test uses the same fresh learner before enrollment.
        if (width===375) {
          await page.evaluate(()=>localStorage.clear());
          await page.goto('/courses/'+c.courseId);
          await page.getByRole('button',{name:'Đăng nhập để đăng ký'}).click();
          await page.getByLabel('Địa chỉ Email',{exact:true}).fill(email);
          await page.getByLabel('Mật khẩu',{exact:true}).fill(password);
          await page.getByRole('button',{name:'Đăng nhập hệ thống'}).click();
          await page.waitForURL('**/courses/'+c.courseId);
          check('GUEST_RETURN_WITHOUT_ENROLL',false,(await request(actor,'GET','/courses/'+c.courseId)).isEnrolled);
        }
        await page.goto('/student/dashboard');
        await page.getByText('Bạn chưa đăng ký khóa học nào',{exact:true}).waitFor();
        await page.evaluate(()=>{window.__qaClicks=0; document.addEventListener('click',e=>{if(e.isTrusted && e.target instanceof Element && e.target.closest('a,button'))window.__qaClicks++;});});
        let posts=0;
        page.on('request',r=>{if(r.method()==='POST' && new URL(r.url()).pathname==='/api/v1/courses/'+c.courseId+'/enroll')posts++;});
        await page.getByRole('navigation',{name:'Điều hướng học viên'}).getByRole('link',{name:'Khám phá khóa học',exact:true}).click();
        const card=page.getByRole('heading',{name:course.title,exact:true}).locator('..').locator('..');
        await card.getByRole('button',{name:'Xem chi tiết',exact:true}).click();
        await page.getByRole('button',{name:'ENROLL NOW',exact:true}).click();
        await page.getByRole('button',{name:'ĐÃ ĐĂNG KÝ',exact:true}).waitFor();
        check('ENROLL_'+width,{clicks:3,posts:1},{clicks:await page.evaluate(()=>window.__qaClicks),posts});
        await layout(page,'STUDENT_LAYOUT_'+width); await shot(page,'student-'+width);
      } finally {await close(ctx);}
    }
    stage='quiz-pass-failed-retake';
    const {ctx,page}=await contextFor('qa375',375);
    try {
      if (!prior) {
      const studentQuiz=await request('qa375','GET','/quizzes/'+c.quizId);
      check('NO_EARLY_ANSWER_REVEAL',false,JSON.stringify(studentQuiz).includes('"isCorrect"'));
      await page.goto('/courses/'+c.courseId);
      await page.getByRole('button',{name:quizLesson.title,exact:true}).click();
      await page.getByTestId('start-quiz-btn').click();
      async function answer(correct) {
        for (const q of quiz.questions) {
          const selected = correct ? q.options.filter(o=>o.isCorrect) : [q.options.find(o=>!o.isCorrect)];
          for (const opt of selected) {
            assert.ok(opt);
            await page.locator('label:has(input[name="question-'+q.id+'"])').filter({hasText:opt.text}).locator('input').check();
          }
        }
        page.once('dialog',d=>d.accept());
        await page.getByTestId('submit-quiz-btn').click();
        await page.getByTestId('quiz-result-container').waitFor();
      }
      await answer(true);
      let detail=await request('qa375','GET','/courses/'+c.courseId);
      check('QUIZ_PASS',{score:'100',percent:50},{score:await page.getByTestId('quiz-result-score').textContent(),percent:detail.courseProgress.percent});
      await page.getByTestId('retry-quiz-btn').click(); await answer(false);
      detail=await request('qa375','GET','/courses/'+c.courseId);
      check('FAILED_RETAKE_STICKY',{score:'0',completed:true,percent:50},{score:await page.getByTestId('quiz-result-score').textContent(),completed:detail.modules.flatMap(m=>m.lessons).find(l=>l.id===c.quizLessonId).progress.completed,percent:detail.courseProgress.percent});
      await shot(page,'quiz-failed-retake');
      }
      stage='video-play-pause-resume';
      await page.goto('/courses/'+c.courseId);
      await page.getByText(videoLesson.title,{exact:true}).click();
      const video=page.locator('video'); await video.waitFor();
      await video.evaluate(v=>v.play());
      await page.waitForFunction(()=>document.querySelector('video')?.currentTime>=4);
      const saved=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/lessons/'+c.videoLessonId+'/progress' && r.request().method()==='POST');
      await video.evaluate(v=>v.pause());
      const save=await saved, position=(await save.json()).lastPosition;
      check('VIDEO_PROGRESS_SAVE',{status:200,valid:true},{status:save.status(),valid:position>=3 && position<108});
      await page.reload(); await page.getByText(videoLesson.title,{exact:true}).click();
      await page.waitForFunction(pos=>{const v=document.querySelector('video');return v && !v.seeking && Math.abs(v.currentTime-pos)<=1;},position);
      const metadata=await video.evaluate(v=>({duration:v.duration,width:v.videoWidth,height:v.videoHeight,muted:v.muted,volume:v.volume,hasAudio:typeof v.webkitAudioDecodedByteCount==='number' && v.webkitAudioDecodedByteCount>0}));
      check('VIDEO_METADATA',{duration:120,width:320,height:240},{duration:metadata.duration,width:metadata.width,height:metadata.height});
      report.mediaMetadata=metadata;
      check('VIDEO_RESUME',true,Math.abs(await video.evaluate(v=>v.currentTime)-position)<=1);
      stage='video-real-time-full-playback'; console.log('VIDEO_PLAYBACK_STARTED_120_SECONDS');
      await video.evaluate(v=>{v.muted=false;v.volume=0.5;return v.play();});
      await page.waitForFunction(()=>document.querySelector('video')?.ended,null,{timeout:150000});
      await page.waitForFunction(()=>document.body.textContent.includes('Đã hoàn thành 2 / 2 bài học bắt buộc'),null,{timeout:15000});
      const finalDetail=await request('qa375','GET','/courses/'+c.courseId);
      check('VIDEO_AND_COURSE_COMPLETION',100,finalDetail.courseProgress.percent);
      const played=await video.evaluate(v=>({ended:v.ended,time:v.currentTime,audioDecodedBytes:v.webkitAudioDecodedByteCount,videoDecodedFrames:v.webkitDecodedFrameCount,muted:v.muted,volume:v.volume}));
      check('BROWSER_AUDIO_DECODED',true,played.audioDecodedBytes>0 && played.muted===false && played.volume>0); report.playback=played;
      await shot(page,'video-completed');
    } finally {await close(ctx);}
    stage='owner-admin-responsive-authorization';
    for (const actor of ['instructor','admin']) for (const width of [360,375,768,1440,1920]) {
      const {ctx,page}=await contextFor(actor,width);
      try {
        await page.goto('/'+actors[actor].role+'/dashboard');
        await page.getByLabel('Khóa học đã xuất bản').selectOption(c.courseId);
        for (const id of ['analytics-video-table','analytics-quiz-table','risk-students-table']) await page.getByTestId(id).waitFor();
        await layout(page,actor.toUpperCase()+'_LAYOUT_'+width); await shot(page,actor+'-'+width);
      } finally {await close(ctx);}
    }
    for (const endpoint of ['/analytics/overview','/analytics/videos','/analytics/quizzes','/risk-students']) {
      await request('other','GET','/courses/'+c.courseId+endpoint,undefined,403);
      await request('outsider','GET','/courses/'+c.courseId+endpoint,undefined,403);
    }
    check('FOREIGN_INSTRUCTOR_AND_STUDENT_ANALYTICS_DENIED',8,8);
    check('OUTSIDER_FRESH_AFTER',false,(await request('outsider','GET','/courses/'+c.courseId)).isEnrolled);
    check('NO_BROWSER_ERRORS',[],report.pageErrors); check('NO_HTTP_5XX',[],report.unexpectedHttp);
    report.after=witness(c); check('SAME_RUNTIME_AND_DATABASE',before,report.after);
    report.completed=true;
  } catch (e) {
    report.failure={stage,type:e.name}; console.error('MAC_TARGET_STOPPED '+stage+' '+e.name); process.exitCode=1;
  } finally {
    for(const ctx of contexts) try{await ctx.close();}catch{}
    await browser?.close();
    report.finishedAt=new Date().toISOString();
    report.counts={pass:report.checks.filter(c=>c.result==='PASS').length,fail:report.checks.filter(c=>c.result==='FAIL').length+(report.failure && !report.checks.some(c=>c.result==='FAIL') ? 1:0)};
    fs.writeFileSync(path.join(output,'checks.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
    console.log(JSON.stringify({completed:!!report.completed,counts:report.counts,humanAudibility:report.humanAudibility,failure:report.failure}));
  }
}
if(require.main===module) {
  const [config,output,execute,...extra]=process.argv.slice(2);
  if(execute!=='--execute' || extra.length) throw new Error('USAGE_PRIVATE_CONFIG_NEW_OUTPUT_EXECUTE');
  Promise.resolve().then(()=>run(JSON.parse(fs.readFileSync(privateFile(config))),path.resolve(output))).catch(e=>{console.error('MAC_TARGET_SETUP_FAILED '+e.name);process.exitCode=1;});
}
module.exports={privateFile,validateConfig,witness};
