'use strict';
// Opt-in, additive synthetic content. No reset, delete or credential export.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {privateFile}=require('./lib/private-file.cjs');
const definitions=require('./fixtures/course-library-vi.json');
async function main(){
 const [configFile,stateFile,execute,...extra]=process.argv.slice(2);
 assert.ok(execute==='--execute' && extra.length===0,'USAGE_PRIVATE_CONFIG_NEW_PRIVATE_STATE_EXECUTE');
 const configPath=privateFile(configFile),cfg=JSON.parse(fs.readFileSync(configPath));
 const origin=new URL(cfg.origin);assert.ok(origin.protocol==='http:' && ['127.0.0.1','[::1]'].includes(origin.hostname) && origin.pathname==='/' && !origin.username && !origin.password && !origin.search && !origin.hash,'LOOPBACK_HTTP_ORIGIN_REQUIRED');
 assert.ok(path.isAbsolute(stateFile) && !fs.existsSync(stateFile),'NEW_PRIVATE_STATE_REQUIRED');
 assert.equal(fs.realpathSync(path.dirname(stateFile)),path.dirname(configPath),'STATE_MUST_SHARE_PRIVATE_CONFIG_DIRECTORY');
 assert.equal(fs.statSync(path.dirname(configPath)).mode & 0o077,0,'PRIVATE_DIRECTORY_MODE_0700_REQUIRED');
 const password=fs.readFileSync(privateFile(cfg.credentialFile),'utf8').trim();
 assert.ok(password.length>=16 && Buffer.byteLength(password)<=72);
 const state={startedAt:new Date().toISOString(),origin:origin.origin,definitionsSha256:createHash('sha256').update(fs.readFileSync(path.join(__dirname,'fixtures/course-library-vi.json'))).digest('hex'),courses:[],complete:false};
 const fd=fs.openSync(stateFile,'wx',0o600);fs.closeSync(fd);
 const save=()=>fs.writeFileSync(stateFile,JSON.stringify(state,null,2)+'\n',{mode:0o600});save();
 let token;
 async function call(method,route,body,status=200){
  const r=await fetch(origin.origin+'/api/v1'+route,{method,redirect:'error',signal:AbortSignal.timeout(20000),headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  assert.equal(r.status,status,'UNEXPECTED_API_STATUS');return r.json();
 }
 try{
  const auth=await call('POST','/auth/login',{email:cfg.instructorEmail,password});assert.equal(auth.user.role,'instructor');token=auth.accessToken;
  for(const d of definitions){
   const c=await call('POST','/courses',{title:d.title,description:d.description,category:d.category,status:'draft'},201);
   const record={id:c.id,title:c.title,status:'draft'};state.courses.push(record);save();
   const m=await call('POST','/courses/'+c.id+'/modules',{title:'Kiến thức nền tảng và Tự đánh giá',orderIndex:0},201);record.moduleId=m.id;save();
   const l=await call('POST','/courses/modules/'+m.id+'/lessons',{title:'Bài kiểm tra: '+d.title,type:'quiz',required:true,orderIndex:0},201);record.lessonId=l.id;save();
   const q=await call('POST','/lessons/'+l.id+'/quiz',{title:'Tự đánh giá — '+d.title,maxAttempts:3,questions:d.questions.map(([text,choices,answer],orderIndex)=>({text,type:'single',points:1,orderIndex,options:choices.map((text,i)=>({text,isCorrect:i===answer}))}))},201);record.quizId=q.id;save();
   assert.equal(q.questions.length,5);await call('POST','/quizzes/'+q.id+'/publish',{});await call('PATCH','/courses/'+c.id,{status:'published'});
   const actual=await call('GET','/quizzes/'+q.id);assert.equal(actual.status,'published');assert.equal(actual.questions.length,5);
   record.status='published';record.questions=5;save();console.log('CREATED '+record.title);
  }
  state.complete=true;state.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({created:5,questions:25,oldRowsDeleted:0}));
 }catch(e){state.failure=e.name;save();throw new Error('COURSE_SEED_STOPPED_INSPECT_PRIVATE_STATE_DO_NOT_BLINDLY_RETRY');}
}
if(require.main===module)main().catch(e=>{console.error(e.message==='COURSE_SEED_STOPPED_INSPECT_PRIVATE_STATE_DO_NOT_BLINDLY_RETRY'?e.message:'COURSE_SEED_SETUP_REJECTED');process.exitCode=1;});
