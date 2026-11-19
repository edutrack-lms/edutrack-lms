'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {privateDirectory,readState,composeSettings,assertLocalDocker}=require('./local/control.cjs');
async function main(){
  const [privatePath,output,...extra]=process.argv.slice(2);assert.ok(privatePath&&output&&!extra.length&&!fs.existsSync(output));
  const root=path.resolve(__dirname,'..'),directory=privateDirectory(privatePath,root),state=readState(directory,root);
  assert.equal(state.advancedEnabled,true);assertLocalDocker();
  const report={version:1,scope:'INTEGRATED_COMPOSE_SECURITY_SMOKE_NOT_OFFICIAL_EXPECTED',
    checkoutSha:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
    trackedDirty:!!execFileSync('git',['-c','core.fsmonitor=false','status','--porcelain','--untracked-files=no'],{cwd:root,encoding:'utf8'}).trim(),
    target:'Dedicated local Compose project',origin:`http://127.0.0.1:${state.port}`,checks:[]};
  const fd=fs.openSync(output,'wx',0o600),password=fs.readFileSync(path.join(directory,'demo_password'),'utf8').trim();
  const settings=composeSettings(directory,root,state);
  const inspect=(script,...args)=>JSON.parse(execFileSync('docker',[...settings.args,'run','--rm','--no-deps','initialize',
    'node','scripts/local/'+script,...args],{cwd:root,env:settings.env,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim());
  let stage='login';
  const request=async(route,{token,method='GET',body,status=200,origin}={})=>{
    const r=await fetch(report.origin+'/api/v1'+route,{method,headers:{...(token?{authorization:'Bearer '+token}:{}),
      ...(body?{'content-type':'application/json'}:{}),...(origin?{origin}:{})},...(body?{body:JSON.stringify(body)}:{}),
      redirect:'error',signal:AbortSignal.timeout(20000)});
    assert.equal(r.status,status);return {body:r.status===204?null:await r.json(),headers:r.headers};
  };
  const record=(id,action)=>report.checks.push({id,action,status:'PASS'});
  try{
    const login=async email=>(await request('/auth/login',{method:'POST',body:{email,password}})).body.accessToken;
    const owner=await login('s5.demo.instructor@example.test'),other=await login('s7.local.other-instructor@example.test'),
      student=await login('s5.demo.new@example.test'),admin=await login('s5.demo.admin@example.test');
    const actor=(await request('/auth/me',{token:owner})).body.id;
    const course=(await request('/courses',{token:owner,method:'POST',status:201,body:{title:'S7 release audit '+randomBytes(4).toString('hex')}})).body;
    stage='readonly_gateway';const before=inspect('check-database.cjs');
    for(const endpoint of ['analytics/overview','analytics/videos','analytics/quizzes','risk-students']){
      const route=`/courses/${course.id}/${endpoint}`;
      await request(route,{status:401});await request(route,{token:'invalid-token',status:401});
      await request(route,{token:student,status:403});await request(route,{token:other,status:403});
      await request(route,{token:owner});await request(route,{token:admin});
    }
    record('RELEASE-SEC-01','24 gateway GETs enforce JWT, student/foreign ownership and owner/admin access');
    const allowed=await request(`/courses/${course.id}/analytics/overview`,{token:owner,origin:'http://localhost:5173'});
    const denied=await request(`/courses/${course.id}/analytics/overview`,{token:owner,origin:'http://unapproved.example.test'});
    assert.equal(allowed.headers.get('access-control-allow-origin'),'http://localhost:5173');
    assert.notEqual(denied.headers.get('access-control-allow-origin'),'http://unapproved.example.test');
    record('RELEASE-SEC-07','Gateway preserves approved local CORS policy; header smoke complements Tu browser evidence');
    const after=inspect('check-database.cjs');assert.deepEqual(after.inventory,before.inventory);
    report.readOnlyInventory={status:'PASS',before:before.inventory,after:after.inventory};
    stage='audit_mutations';
    await request('/courses/'+course.id,{method:'PATCH',token:other,status:403,body:{status:'published'}});
    await request('/courses/'+course.id,{method:'PATCH',token:owner,body:{status:'published'}});
    await request('/courses/'+course.id,{method:'PATCH',token:owner,body:{status:'published'}});
    await request('/courses/'+course.id,{method:'PATCH',token:owner,body:{status:'draft'}});
    await request('/courses/'+course.id,{method:'DELETE',token:owner,status:204});
    stage='audit_inspection';const audit=inspect('check-course-audit.cjs',course.id,actor);
    assert.equal(audit.status,'PASS');report.audit=audit;
    record('RELEASE-SEC-08','Publish/unpublish/delete have exactly three JWT actor audit events; denied/noop add none');
    report.status='PASS';
  }catch{report.status='FAIL';report.failedStage=stage;process.exitCode=1;}
  finally{
    report.counts={pass:report.checks.length,fail:report.status==='FAIL'?1:0};
    report.limitations=['Small technical smoke on an isolated Compose target, not NFR-05 or official S7-A/B/C/D.',
      'Browser enforcement and forced audit rollback use separately identified regression evidence; this smoke does not rerun them.'];
    fs.writeFileSync(fd,JSON.stringify(report,null,2)+'\n');fs.closeSync(fd);
    console.log(JSON.stringify({status:report.status,counts:report.counts}));
  }
}
main().catch(()=>{console.error('RELEASE_CHECK_FAILED (private input omitted)');process.exitCode=1;});
