'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../../..');
const {createApp,pool}=require(path.join(root,'backend/index.js'));
const {source}=require('./source.cjs');
async function main(){
 const output=process.argv[2];if(!output||!path.isAbsolute(output)||fs.existsSync(output))throw new Error('AUDIT_OUTPUT_REQUIRED_NEW_ABSOLUTE');
 let failure=false;
 const db={query:async(sql,args)=>{
  if(/FROM\s+users\s+WHERE\s+id/.test(sql))return {rows:[{id:args[0],role:args[0]==='teacher'?'instructor':'student',status:'active',email:'synthetic@example.test',name:'Synthetic'}]};
  if(failure){const e=new Error('synthetic driver detail');e.code='42P01';throw e;}
  if(sql.includes('COUNT(*)'))return {rows:[{total:0}]};
  return {rows:[]};
 }};
 const app=createApp({db,tokenService:{verifyAccessToken:value=>({sub:value})}}),server=app.listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const results=[];
 try{
  const scenarios=[
   ['pagination-junk','GET','/courses?page=1junk',null,null],
   ['pagination-decimal','GET','/courses?page=1.5',null,null],
   ['pagination-repeated','GET','/courses?limit=2&limit=3',null,null],
   ['pagination-unsafe','GET','/courses?page=9007199254740993',null,null],
   ['invalid-course-uuid','GET','/courses/not-a-uuid',null,null],
   ['invalid-course-body','POST','/courses',{},'teacher'],
   ['invalid-enroll-uuid','POST','/courses/not-a-uuid/enroll',null,'learner'],
   ['missing-lesson-get','GET','/lessons/00000000-0000-4000-8000-000000000001',null,'learner'],
   ['missing-course-progress-get','GET','/courses/00000000-0000-4000-8000-000000000001/progress',null,'learner'],
   ['global-driver-error-code','GET','/courses',null,null]
  ];
  for(const [id,method,route,body,token]of scenarios){failure=id==='global-driver-error-code';
   const r=await fetch(`http://127.0.0.1:${server.address().port}/api/v1${route}`,{method,headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(5000)});
   const data=await r.json();results.push({id,method,path:'/api/v1'+route,status:r.status,code:data.code||null,...('page'in data?{page:data.page,limit:data.limit}:{}),requestIdPresent:typeof data.requestId==='string'});
  }
  fs.writeFileSync(output,JSON.stringify({kind:'SOURCE_ROUTER_PROBES_WITH_STUB_DB_AUTH',source:source(),realDatabaseUsed:false,productAcceptance:false,results},null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({probes:results.length,output,realDatabaseUsed:false}));
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await pool.end();}
}
main().catch(()=>{console.error('API_AUDIT_PROBE_FAILED (private values omitted)');process.exitCode=1;});
