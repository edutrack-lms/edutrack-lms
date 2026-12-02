'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {Pool}=require('/app/backend/node_modules/pg');const {inventory,normalizedConstraints}=require('/kit/inventory.cjs');
const historical=JSON.parse(fs.readFileSync('/target/frozen-release-baseline.json'));
const expected=JSON.parse(fs.readFileSync('/target/target-preflight.json'));
const pool=new Pool({host:'database',port:5432,database:'edutrack_s7_local_test',user:'postgres',password:fs.readFileSync('/kit/config/database_password','utf8').trim(),max:3,connectionTimeoutMillis:8000});
const save=(name,value)=>fs.writeFileSync('/backup/'+name,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});
(async()=>{const client=await pool.connect();try{
 await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 const system=(await client.query('SELECT system_identifier::text AS id FROM pg_control_system()')).rows[0].id;assert.equal(system,expected.targetSystemIdentifier);
 const snapshot=(await client.query('SELECT pg_export_snapshot() AS id')).rows[0].id;
 const current=await inventory(pool,['edutrack_local_runtime','edutrack_local_snapshot','postgres'],snapshot);
 for(const key of Object.keys(historical))if(key!=='data')assert.deepEqual(key==='constraints'?normalizedConstraints(current[key]):current[key],key==='constraints'?normalizedConstraints(historical[key]):historical[key],key);
 const defaults=(await client.query("SELECT count(*)::int AS n FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace WHERE d.defaclnamespace=0 OR n.nspname='public'")).rows[0].n;assert.equal(defaults,0);
 const users=(await client.query("SELECT id FROM users WHERE email='s5.demo.outsider@example.test'")).rows;assert.equal(users.length,1);
 const prestate=(await client.query(`SELECT (SELECT count(*)::int FROM enrollments WHERE student_id=$1 AND course_id=$2) AS enrollments,
  (SELECT count(*)::int FROM submissions WHERE student_id=$1 AND quiz_id=$3) AS quiz_attempts,
  (SELECT count(*)::int FROM lesson_progress p JOIN lessons l ON l.id=p.lesson_id JOIN modules m ON m.id=l.module_id WHERE p.student_id=$1 AND m.course_id=$2) AS progress_rows`,[users[0].id,'1ad2af83-de44-5cd8-a5f0-63ec34066177','83aabc33-ad0f-51fb-a39b-0f4806f93f12'])).rows[0];
 assert.deepEqual(prestate,{enrollments:0,quiz_attempts:0,progress_rows:0});
 save('frozen-catalog-data.json',current);save('snapshot-ready.json',{snapshot,atUtc:new Date().toISOString(),sourceSystemIdentifier:system,
  currentDatasetSelectedByQuan:true,catalogAclRolesMatchHistoricalCheckpoint:true,globalPublicDefaultAclEntries:0,outsiderPrestate:prestate,
  tables:current.data.length,writes:0});
 const deadline=Date.now()+180000;while(!fs.existsSync('/backup/dump-finished.json')){assert.ok(Date.now()<deadline,'SNAPSHOT_DEADLINE');await new Promise(r=>setTimeout(r,200));}
 save('snapshot-released.json',{atUtc:new Date().toISOString(),status:'EXPORTED_SNAPSHOT_HELD_UNTIL_DUMP_COMPLETED'});
}finally{await client.query('ROLLBACK');client.release();await pool.end();}})().catch(e=>{console.error('NEW_DATA_CHECKPOINT_FAILED:'+e.name+':'+(e.code||'ASSERTION'));process.exitCode=1;});
