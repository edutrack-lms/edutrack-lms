'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {Pool}=require('/app/backend/node_modules/pg');
const {inventory,normalizedConstraints}=require('/kit/inventory.cjs');
const {preflight}=require('/app/backend/scripts/lib/analytics-db-preflight');
const baselineBytes=fs.readFileSync('/target/frozen-release-baseline.json'),baseline=JSON.parse(baselineBytes);
const old=JSON.parse(fs.readFileSync('/target/target-preflight.json'));
const pool=new Pool({host:'database',port:5432,database:'edutrack_s7_local_test',user:'postgres',password:fs.readFileSync('/kit/config/database_password','utf8').trim(),max:2,connectionTimeoutMillis:10000});
(async()=>{
 try{
  const current=await inventory(pool,['edutrack_local_runtime','edutrack_local_snapshot','postgres']);
  for(const key of Object.keys(baseline))assert.deepEqual(key==='constraints'?normalizedConstraints(current[key]):current[key],key==='constraints'?normalizedConstraints(baseline[key]):baseline[key],key);
  const system=(await pool.query('SELECT system_identifier::text AS id FROM pg_control_system()')).rows[0].id;assert.equal(system,old.targetSystemIdentifier);
  const defaults=(await pool.query("SELECT count(*)::int AS n FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace WHERE d.defaclnamespace=0 OR n.nspname='public'")).rows[0].n;assert.equal(defaults,0);
  const permissions=await preflight(pool,{runtimeRole:'edutrack_local_runtime',snapshotRole:'edutrack_local_snapshot'});assert.equal(permissions.status,'PASS');
  const identities=[];
  for(const [role,key] of [['edutrack_local_runtime','runtime_password'],['edutrack_local_snapshot','snapshot_password']]){
   const p=new Pool({host:'database',port:5432,database:'edutrack_s7_local_test',user:role,password:fs.readFileSync('/kit/config/'+key,'utf8').trim(),max:1,connectionTimeoutMillis:10000});
   try{
    const c=await p.connect();try{
     await c.query('BEGIN READ ONLY');
     const row=(await c.query(`SELECT current_user AS role,current_database() AS database,current_schema() AS schema,
       to_json(current_schemas(false)) AS effective_schemas,current_setting('search_path') AS search_path,current_setting('transaction_read_only') AS read_only`)).rows[0];
     assert.equal(row.role,role);assert.equal(row.database,'edutrack_s7_local_test');assert.equal(row.schema,'public');assert.deepEqual(row.effective_schemas,['public']);assert.equal(row.read_only,'on');identities.push(row);
    }finally{await c.query('ROLLBACK');c.release();}
   }finally{await p.end();}
  }
  console.log(JSON.stringify({status:'CURRENT_TARGET_BINDINGS_PASS',atUtc:new Date().toISOString(),tables:16,allDataAndCatalogUnchanged:true,
    targetSystemIdentifier:system,baselineSha256:createHash('sha256').update(baselineBytes).digest('hex'),globalPublicDefaultAclEntries:0,
    permissions,defaultIdentities:identities,writes:0,newBackup:false,newRecovery:false,newNfr:false}));
 }finally{await pool.end();}
})().catch(e=>{console.error('GATE50_REFRESH_FAILED:'+e.name+':'+(e.code||'ASSERTION'));process.exitCode=1;});
