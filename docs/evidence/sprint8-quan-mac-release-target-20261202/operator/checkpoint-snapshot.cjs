'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {Pool}=require('/app/backend/node_modules/pg');
const {inventory,normalizedConstraints}=require('/kit/inventory.cjs');
const baseline=JSON.parse(fs.readFileSync('/target/frozen-release-baseline.json'));
const expected=JSON.parse(fs.readFileSync('/target/target-preflight.json'));
const pool=new Pool({host:'database',port:5432,database:'edutrack_s7_local_test',user:'postgres',
 password:fs.readFileSync('/kit/config/database_password','utf8').trim(),max:3,connectionTimeoutMillis:10000});
const save=(n,v)=>fs.writeFileSync('/backup/'+n,JSON.stringify(v,null,2)+'\n',{mode:0o600,flag:'wx'});
(async()=>{
 const client=await pool.connect();
 try{
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const identity=(await client.query('SELECT system_identifier::text AS id FROM pg_control_system()')).rows[0].id;
  assert.equal(identity,expected.targetSystemIdentifier,'same target cluster after network adjustment');
  const snapshot=(await client.query('SELECT pg_export_snapshot() AS id')).rows[0].id;
  const actual=await inventory(pool,['edutrack_local_runtime','edutrack_local_snapshot','postgres'],snapshot);
  for(const k of Object.keys(baseline))assert.deepEqual(k==='constraints'?normalizedConstraints(actual[k]):actual[k],k==='constraints'?normalizedConstraints(baseline[k]):baseline[k],k);
  const defaults=(await client.query("SELECT count(*)::int AS n FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace WHERE d.defaclnamespace=0 OR n.nspname='public'")).rows[0].n;
  assert.equal(defaults,0);
  save('frozen-catalog-data.json',actual);
  save('snapshot-ready.json',{snapshot,at:new Date().toISOString(),sourceSystemIdentifier:identity,all16TableHashesAndCatalogMatchFrozenTarget:true,globalPublicDefaultAclEntries:0});
  const deadline=Date.now()+180000;
  while(!fs.existsSync('/backup/dump-finished.json')){
   if(Date.now()>deadline)throw new Error('SNAPSHOT_HOLD_DEADLINE');
   await new Promise(r=>setTimeout(r,200));
  }
  save('snapshot-released.json',{at:new Date().toISOString(),status:'DUMP_SNAPSHOT_HELD_UNTIL_FINISH'});
 }finally{await client.query('ROLLBACK');client.release();await pool.end();}
})().catch(e=>{console.error('RELEASE_CHECKPOINT_SNAPSHOT_FAILED:'+e.name);process.exitCode=1;});
