'use strict';
// New isolated release DB only. No source DB access and no raw rows in reports.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {Pool}=require('/app/backend/node_modules/pg');
const {inventory,normalizedConstraints}=require('/kit/inventory.cjs');
const {preflight}=require('/app/backend/scripts/lib/analytics-db-preflight');
const kit=JSON.parse(fs.readFileSync('/kit/manifest.json'));
const baseline=JSON.parse(fs.readFileSync('/kit/frozen-catalog-data.json'));
const cfg=JSON.parse(fs.readFileSync('/run/task/target-public-input.json'));
const fixture=require('/run/task/fixture.cjs').buildFixture(cfg.mediaUrl,120);
const db=new Pool({host:'database',port:5432,database:kit.database,user:'postgres',
 password:fs.readFileSync('/kit/config/database_password','utf8').trim(),
 options:'-c search_path=public -c timezone=UTC',max:2,connectionTimeoutMillis:10000});
const roles=['edutrack_local_runtime','edutrack_local_snapshot','postgres'];
const save=(name,value)=>fs.writeFileSync('/run/task/'+name,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});
async function defaults(){
 return (await db.query(`SELECT pg_get_userbyid(d.defaclrole) AS role,
 CASE WHEN d.defaclnamespace=0 THEN '<global>' ELSE n.nspname END AS schema,
 d.defaclobjtype,CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END AS grantee,
 pg_get_userbyid(a.grantor) AS grantor,a.privilege_type,a.is_grantable
 FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace
 LEFT JOIN LATERAL aclexplode(d.defaclacl) a ON true
 WHERE d.defaclnamespace=0 OR n.nspname='public'
 ORDER BY 1,2,3,4,5,6,7`)).rows;
}
(async()=>{
 try{
  assert.match(cfg.mediaUrl,/^http:\/\/127\.0\.0\.1:5180\/media\/edutrack-hoc-chu-dong-120s\.mp4$/);
  const before=await inventory(db,roles);
  for(const k of Object.keys(baseline)) assert.deepEqual(k==='constraints'?normalizedConstraints(before[k]):before[k],k==='constraints'?normalizedConstraints(baseline[k]):baseline[k],k);
  assert.deepEqual(await defaults(),[],'global/public defaults match authenticated original dump TOC');
  const assets=fixture.rows.filter(r=>r.table==='video_assets');assert.equal(assets.length,2);
  const ledger=[];const client=await db.connect();
  try{
   await client.query('BEGIN');
   for(const asset of assets){
    const result=await client.query('SELECT to_jsonb(v) AS row FROM video_assets v WHERE id=$1 FOR UPDATE',[asset.row.id]);
    assert.equal(result.rowCount,1);const old=result.rows[0].row;
    assert.equal(old.lesson_id,asset.row.lesson_id);assert.equal(old.status,'ready');assert.equal(old.duration,120);
    const oldUrl=new URL(old.storage_url);assert.equal(oldUrl.origin,'http://127.0.0.1:5173');assert.equal(oldUrl.pathname,'/fixtures/lesson-120s.mp4');
    const changed=await client.query('UPDATE video_assets SET storage_url=$1 WHERE id=$2 AND storage_url=$3 RETURNING to_jsonb(video_assets) AS row',[cfg.mediaUrl,asset.row.id,old.storage_url]);
    assert.equal(changed.rowCount,1);assert.deepEqual(changed.rows[0].row,{...old,storage_url:cfg.mediaUrl});
    ledger.push({table:'video_assets',id:asset.row.id,lessonId:old.lesson_id,field:'storage_url',before:old.storage_url,after:cfg.mediaUrl,durationSeconds:120,status:'ready'});
   }
   await client.query('COMMIT');
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
  const after=await inventory(db,roles);
  for(const k of Object.keys(before)){
   if(k==='data')continue;
   assert.deepEqual(k==='constraints'?normalizedConstraints(after[k]):after[k],k==='constraints'?normalizedConstraints(before[k]):before[k],k);
  }
  const changes=[];
  for(let i=0;i<before.data.length;i++){
   const a=before.data[i],b=after.data[i];assert.equal(a.table,b.table);assert.equal(a.count,b.count);
   if(a.sha256!==b.sha256)changes.push(a.table);
  }
  assert.deepEqual(changes,['video_assets']);assert.deepEqual(await defaults(),[]);
  const canonical=await preflight(db,{runtimeRole:'edutrack_local_runtime',snapshotRole:'edutrack_local_snapshot'});assert.equal(canonical.status,'PASS');
  const defaultRuntimeIdentities=[];
  for(const [role,key] of [['edutrack_local_runtime','runtime_password'],['edutrack_local_snapshot','snapshot_password']]){
   const p=new Pool({host:'database',port:5432,database:kit.database,user:role,password:fs.readFileSync('/kit/config/'+key,'utf8').trim(),max:1,connectionTimeoutMillis:10000});
   try{
    const client=await p.connect();
    try{
     await client.query('BEGIN READ ONLY');
     const row=(await client.query(`SELECT current_database() AS database,current_user AS role,
      current_schema() AS schema,to_json(current_schemas(false)) AS effective_schemas,
      current_setting('search_path') AS search_path,current_setting('transaction_read_only') AS transaction_read_only`)).rows[0];
     assert.equal(row.database,kit.database);assert.equal(row.role,role);assert.equal(row.schema,'public');assert.deepEqual(row.effective_schemas,['public']);assert.equal(row.transaction_read_only,'on');
     defaultRuntimeIdentities.push(row);
    }finally{await client.query('ROLLBACK');client.release();}
   }finally{await p.end();}
  }
  const id=(await db.query('SELECT system_identifier::text AS id FROM pg_control_system()')).rows[0].id;
  save('frozen-release-baseline.json',after);
  save('media-fixture-ledger.json',{scope:'NEW_ISOLATED_RELEASE_TARGET_ONLY',changes:ledger,onlyChangedTable:'video_assets',other15TableHashesUnchanged:true,catalogOwnerAclRolesUnchanged:true,globalAndPublicDefaultAcl:[]});
  save('target-preflight.json',{status:'PASS',targetSystemIdentifier:id,database:kit.database,schema:'public',canonical,defaultRuntimeIdentities,
   globalAndPublicDefaultAcl:[],originalDataMatchBeforeDelta:true,newFrozenDataset:true,changedTables:changes,changedRows:2,
   fixture:{courseId:fixture.courseId,videoLessonId:fixture.videoLessonId,quizId:fixture.quizId,mediaUrl:cfg.mediaUrl,durationSeconds:120,
    actorAliases:fixture.accounts.map(({key,email,role})=>({key,email,role})),freshStudentAlias:'outsider'},
   sourceBaseline:kit.files['frozen-catalog-data.json'].sha256,releaseSha:cfg.releaseSha,manifestSha256:cfg.manifestSha256,
   gate50Approved:false,releaseAppStarted:false});
  console.log(JSON.stringify({status:'TARGET_FROZEN_PREFLIGHT_PASS',tables:16,mediaRowsChanged:2,other15TableHashesUnchanged:true,gate50Approved:false}));
 }finally{await db.end();}
})().catch(e=>{console.error(e.name+': TARGET_FREEZE_FAILED (private values omitted)');process.exitCode=1;});
