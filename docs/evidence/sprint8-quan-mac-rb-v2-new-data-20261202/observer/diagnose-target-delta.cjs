'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {Pool}=require('/app/backend/node_modules/pg');const {inventory,normalizedConstraints}=require('/kit/inventory.cjs');
const baseline=JSON.parse(fs.readFileSync('/target/frozen-release-baseline.json'));
const pool=new Pool({host:'database',port:5432,database:'edutrack_s7_local_test',user:'postgres',password:fs.readFileSync('/kit/config/database_password','utf8').trim(),max:1,connectionTimeoutMillis:8000});
const hash=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
(async()=>{try{
 const current=await inventory(pool,['edutrack_local_runtime','edutrack_local_snapshot','postgres']);
 const changed=[];
 for(const key of Object.keys(baseline)){
  const a=key==='constraints'?normalizedConstraints(baseline[key]):baseline[key];const b=key==='constraints'?normalizedConstraints(current[key]):current[key];
  if(hash(a)!==hash(b))changed.push({section:key,expectedSha256:hash(a),currentSha256:hash(b)});
 }
 const tables=current.data.map(row=>({table:row.table,baseline:baseline.data.find(x=>x.table===row.table),current:row})).filter(x=>hash(x.baseline)!==hash(x.current));
 const client=await pool.connect();let prestate;
 try{await client.query('BEGIN READ ONLY');
  const row=(await client.query("SELECT id FROM users WHERE email='s5.demo.outsider@example.test'")).rows;assert.equal(row.length,1);
  prestate=(await client.query(`SELECT (SELECT count(*)::int FROM enrollments WHERE student_id=$1 AND course_id=$2) AS enrollments,
   (SELECT count(*)::int FROM submissions WHERE student_id=$1 AND quiz_id=$3) AS quiz_attempts,
   (SELECT count(*)::int FROM lesson_progress p JOIN lessons l ON l.id=p.lesson_id JOIN modules m ON m.id=l.module_id WHERE p.student_id=$1 AND m.course_id=$2) AS progress_rows`,[row[0].id,'1ad2af83-de44-5cd8-a5f0-63ec34066177','83aabc33-ad0f-51fb-a39b-0f4806f93f12'])).rows[0];
 }finally{await client.query('ROLLBACK');client.release();}
 const system=(await pool.query('SELECT system_identifier::text AS id FROM pg_control_system()')).rows[0].id;
 const old=JSON.parse(fs.readFileSync('/target/target-preflight.json'));
 console.log(JSON.stringify({kind:'READONLY_TARGET_DRIFT_DIAGNOSTIC',atUtc:new Date().toISOString(),changedSections:changed,changedTables:tables,
  targetSystemIdentifierUnchanged:system===old.targetSystemIdentifier,outsiderPrestate:prestate,currentInventory:current,writes:0,repairPerformed:false}));
}finally{await pool.end();}})().catch(e=>{console.error('TARGET_DRIFT_DIAGNOSTIC_FAILED:'+e.name+':'+(e.code||'ASSERTION'));process.exitCode=1;});
