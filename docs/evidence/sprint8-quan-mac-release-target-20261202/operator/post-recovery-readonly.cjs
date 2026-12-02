'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {Pool}=require('/app/backend/node_modules/pg');
const {inventory,normalizedConstraints}=require('/kit/inventory.cjs');
const beforeBytes=fs.readFileSync('/target/frozen-release-baseline.json'),before=JSON.parse(beforeBytes);
const expected=JSON.parse(fs.readFileSync('/target/target-preflight.json'));
const pool=new Pool({host:'database',port:5432,database:'edutrack_s7_local_test',user:'postgres',password:fs.readFileSync('/kit/config/database_password','utf8').trim(),max:2,connectionTimeoutMillis:10000});
(async()=>{
 try{
  const after=await inventory(pool,['edutrack_local_runtime','edutrack_local_snapshot','postgres']);
  for(const k of Object.keys(before))assert.deepEqual(k==='constraints'?normalizedConstraints(after[k]):after[k],k==='constraints'?normalizedConstraints(before[k]):before[k],k);
  const system=(await pool.query('SELECT system_identifier::text AS id FROM pg_control_system()')).rows[0].id;assert.equal(system,expected.targetSystemIdentifier);
  const defaults=(await pool.query("SELECT count(*)::int AS n FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace WHERE d.defaclnamespace=0 OR n.nspname='public'")).rows[0].n;assert.equal(defaults,0);
  fs.writeFileSync('/target/post-recovery-target-readonly.json',JSON.stringify({status:'PASS',scope:'Read-only check of prepared source target after isolated recovery',
   tables:16,all16TableHashesAndCatalogUnchanged:true,clusterIdentityUnchanged:true,targetSystemIdentifier:system,
   baselineSha256:createHash('sha256').update(beforeBytes).digest('hex'),globalPublicDefaultAclEntries:0,appTargetStarted:false,gate50Approved:false},null,2)+'\n',{mode:0o600,flag:'wx'});
  console.log('SOURCE_TARGET_READONLY_16_TABLES_CATALOG_ACL_UNCHANGED');
 }finally{await pool.end();}
})().catch(e=>{console.error('POST_RECOVERY_TARGET_CHECK_FAILED:'+e.name);process.exitCode=1;});
