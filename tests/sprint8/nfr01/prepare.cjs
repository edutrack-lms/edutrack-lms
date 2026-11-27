'use strict';
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {buildPlan,profiles,hash,SEED,AS_OF}=require('./plan.cjs');
const {source,root,privatePath}=require('./source.cjs');
const {localTestUrl}=require('../../../scripts/lib/local-test-url.cjs');
async function main(){
 const [configFile,fixtureFile,...extra]=process.argv.slice(2);if(extra.length)throw new Error('NFR01_PREPARE_USAGE');
 const input=privatePath(configFile,{existing:true}),output=privatePath(fixtureFile);
 if(fs.existsSync(output))throw new Error('NFR01_OUTPUT_EXISTS');
 const cfg=JSON.parse(fs.readFileSync(input));localTestUrl(cfg.databaseUrl);
 if(!/^s7_tu_nfr01_[a-z0-9_]{1,16}$/.test(cfg.schema||'')||!Object.hasOwn(profiles,cfg.profile)||!Number.isInteger(cfg.replica)||cfg.replica<1||cfg.replica>3)throw new Error('NFR01_PROFILE_SCHEMA_REPLICA');
 const src=source();if(src.runtimeDirty)throw new Error('NFR01_RUNTIME_DIRTY');
 // Reuse the existing create-new-only schema/roles loader without modifying #46.
 const baseConfig=privatePath(path.join(path.dirname(output),path.basename(output)+'.base-config.json'));
 fs.writeFileSync(baseConfig,JSON.stringify({...cfg,seed:SEED,asOf:AS_OF}),{flag:'wx',mode:0o600});
 execFileSync(process.execPath,[path.join(root,'tests/sprint7/load/seed-local.cjs'),baseConfig,output],{cwd:root,stdio:['ignore','pipe','pipe']});
 const fixture=JSON.parse(fs.readFileSync(output)),plan=buildPlan();
 const {Pool}=require(path.join(process.env.S7_BACKEND_DIR||path.join(root,'backend'),'node_modules/pg'));
 const db=new Pool({connectionString:fixture.databaseUrl,options:fixture.pgOptions,max:1});let client;
 try{
  client=await db.connect();const identity=(await client.query('SELECT current_schema() AS schema')).rows[0];if(identity.schema!==cfg.schema)throw new Error('NFR01_SCHEMA_IDENTITY');
  await client.query('BEGIN');
  for(const [table,rows]of Object.entries(plan.tables)){
   const extraRows=rows.slice(plan.baseLengths[table]);if(!extraRows.length)continue;
   const cols=Object.keys(extraRows[0]).map(c=>'"'+c+'"').join(',');
   await client.query(`INSERT INTO "${table}" (${cols}) SELECT ${cols} FROM jsonb_populate_recordset(NULL::"${table}",$1::jsonb)`,[JSON.stringify(extraRows)]);
  }
  await client.query('COMMIT');
  const counts={};for(const table of Object.keys(plan.tables)){counts[table]=(await client.query(`SELECT count(*)::int AS n FROM "${table}"`)).rows[0].n;await client.query(`ANALYZE "${table}"`);}
  if(JSON.stringify(counts)!==JSON.stringify(plan.counts))throw new Error('NFR01_COUNTS');
  fixture.nfr01={kind:plan.kind,profile:cfg.profile,replica:cfg.replica,fingerprint:plan.fingerprint,counts,baseFingerprint:plan.baseFingerprint,source:src,matrix:plan.matrix,baselineClean:null,
   scope:'synthetic dataset, not official business oracle; fresh schema per profile/replica',preparedAt:new Date().toISOString()};
  fixture.fingerprint=plan.fingerprint;fs.writeFileSync(output,JSON.stringify(fixture,null,2)+'\n',{mode:0o600});
  console.log(JSON.stringify({status:'NFR01_PREPARED',profile:cfg.profile,replica:cfg.replica,checkoutSha:src.checkoutSha,fingerprint:plan.fingerprint,counts,baselineClean:null}));
 }catch(e){if(client)await client.query('ROLLBACK').catch(()=>{});console.error('NFR01_AUGMENT_FAILED; retain newly created schema for inspection, do not reuse for official measurement');throw e;}
 finally{client?.release();await db.end();}
}
main().catch(()=>{console.error('NFR01_PREPARE_FAILED (private values omitted)');process.exitCode=1;});
