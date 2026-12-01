'use strict';
const fs=require('fs'),assert=require('assert/strict');
const {Pool}=require('/app/backend/node_modules/pg');
const {inventory,normalizedConstraints}=require('/run/task/inventory.cjs');
const {preflight}=require('/app/backend/scripts/lib/analytics-db-preflight');
const cfg=JSON.parse(fs.readFileSync('/run/task/operation.json'));
const roles=['edutrack_local_runtime','edutrack_local_snapshot','postgres'];
const secret=name=>fs.readFileSync('/run/checkpoint/config/'+name,'utf8').trim();
const make=(host,database,role='postgres',key='database_password')=>new Pool({host,port:5432,database,user:role,password:secret(key),options:'-c search_path=public -c timezone=UTC',max:2});
const source=make(cfg.sourceContainer,'edutrack_s7_local_test');
const pools=[source];let exporter;
const save=(name,data)=>fs.writeFileSync('/run/task/'+name,JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600});
const wait=async name=>{for(let i=0;i<6000;i++){if(fs.existsSync('/run/task/'+name))return;await new Promise(r=>setTimeout(r,100));}throw Error('MARKER_TIMEOUT');};
const compare=(a,b)=>{for(const key of Object.keys(a))assert.deepEqual(key==='constraints'?normalizedConstraints(a[key]):a[key],key==='constraints'?normalizedConstraints(b[key]):b[key],key);};
const preflightOptions={runtimeRole:'edutrack_local_runtime',snapshotRole:'edutrack_local_snapshot'};
(async()=>{
 try{
  const sourceIdentity=(await source.query("SELECT current_database() AS database,current_schema() AS schema,system_identifier::text AS system_identifier FROM pg_control_system()")).rows[0];
  assert.equal(sourceIdentity.database,'edutrack_s7_local_test');assert.equal(sourceIdentity.schema,'public');
  const actualRoles=(await source.query("SELECT rolname FROM pg_roles WHERE rolname !~ '^pg_' ORDER BY rolname")).rows.map(x=>x.rolname);assert.deepEqual(actualRoles,roles);
  const sourcePreflight=await preflight(source,preflightOptions);assert.equal(sourcePreflight.status,'PASS');
  exporter=await source.connect();await exporter.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const snapshot=(await exporter.query('SELECT pg_export_snapshot() AS snapshot')).rows[0].snapshot;
  assert.match(snapshot,/^[0-9A-Fa-f-]+$/);
  const before=await inventory(source,roles,snapshot);assert.equal(before.memberships.length,0);
  assert.ok(before.roleAttributes.every(x=>x.rolconfig===null));
  save('source-before.json',before);save('snapshot-ready.json',{snapshot,sourceIdentity,sourcePreflight,at:new Date().toISOString()});
  await wait('dump.finished');await exporter.query('ROLLBACK');exporter.release();exporter=null;
  await wait('target.ready');
  assert.notEqual(cfg.sourceContainer,cfg.targetContainer);
  const admin=make(cfg.targetContainer,'postgres');pools.push(admin);
  const targetId=(await admin.query('SELECT system_identifier::text AS id FROM pg_control_system()')).rows[0].id;
  assert.notEqual(targetId,sourceIdentity.system_identifier,'NEW_CLUSTER_REQUIRED');
  assert.equal((await admin.query("SELECT count(*)::int AS n FROM pg_database WHERE datname='edutrack_s7_local_test'")).rows[0].n,0,'TARGET_DB_MUST_BE_NEW');
  for(const [role,key]of [['edutrack_local_runtime','runtime_password'],['edutrack_local_snapshot','snapshot_password']]){
   const attrs=before.roleAttributes.find(x=>x.rolname===role);
   assert.ok(!attrs.rolsuper&&!attrs.rolinherit&&!attrs.rolcreatedb&&!attrs.rolcreaterole&&!attrs.rolreplication&&!attrs.rolbypassrls&&attrs.rolcanlogin);
   const statement=(await admin.query("SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD %L',$1::text,$2::text) AS sql",[role,secret(key)])).rows[0].sql;
   await admin.query(statement);
  }
  save('roles-ready.json',{targetSystemIdentifier:targetId,sourceSystemIdentifier:sourceIdentity.system_identifier,distinctClusters:true,postgresRolePasswordsDumped:false,roleMapping:'Bootstrap postgres retained; application roles recreated from validated source attributes and private checkpoint secrets.'});
  await wait('restore.finished');
  const target=make(cfg.targetContainer,'edutrack_s7_local_test');pools.push(target);
  const restored=await inventory(target,roles);compare(before,restored);
  const targetPreflight=await preflight(target,preflightOptions);assert.equal(targetPreflight.status,'PASS');
  const runtime=make(cfg.targetContainer,'edutrack_s7_local_test','edutrack_local_runtime','runtime_password');
  const operator=make(cfg.targetContainer,'edutrack_s7_local_test','edutrack_local_snapshot','snapshot_password');pools.push(runtime,operator);
  const refusals=[];
  for(const [pool,label,sql]of [[runtime,'runtime_audit_update_denied',"UPDATE audit_logs SET action='probe' WHERE false"],[operator,'operator_snapshot_update_denied','UPDATE analytics_snapshots SET metric_value=0 WHERE false'],[operator,'operator_course_title_denied',"UPDATE courses SET title='probe' WHERE false"]]){
   await assert.rejects(()=>pool.query(sql),e=>e.code==='42501');refusals.push({label,sqlstate:'42501'});
  }
  save('restored-verified.json',{status:'RESTORED_DATA_CATALOG_ACL_MATCH',sourceIdentity,targetSystemIdentifier:targetId,restored,sourcePreflight,targetPreflight,refusals,normalization:'Only known two PostgreSQL14 forms of questions.chk_question_type are equivalent, per existing Tú recovery comparator.'});
  await wait('smoke.finished');
  compare(before,await inventory(source,roles));compare(restored,await inventory(target,roles));
  const after=await preflight(target,preflightOptions);assert.equal(after.status,'PASS');
  save('final-verified.json',{status:'MAC_CANDIDATE_RECOVERY_VERIFIED',at:new Date().toISOString(),sourceUnchanged:true,targetDataUnchangedByReadSmoke:true,allCatalogPartsMatched:Object.keys(before),tables:16,preflightAfter:after,refusals});
 }catch(error){save('failure-public.json',{code:/^[A-Z0-9_]{1,40}$/.test(error.code||'')?error.code:'RECOVERY_CHECK_FAILED',name:error.name});fs.writeFileSync('/run/task/failure-private.json',JSON.stringify({message:error.message,stack:error.stack},null,2),{mode:0o600});process.exitCode=1;}
 finally{if(exporter){await exporter.query('ROLLBACK').catch(()=>{});exporter.release();}await Promise.all(pools.map(p=>p.end()));}
})();
