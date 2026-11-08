// Local synthetic recovery drill only. Never connects to Neon or a shared DB.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {randomBytes,randomUUID,createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'),privateRoot='/tmp/edutrack-s7-tu-private';
const quote=s=>'"'+s.replaceAll('"','""')+'"';
const digest=s=>createHash('sha256').update(s).digest('hex');
// PG14 pg_dump reparses these two equivalent representations of this ONE
// constraint. Every other definition and validation/deferrability flag stays exact.
const questionDefinitions=[
  "CHECK (((type)::text = ANY ((ARRAY['single'::character varying, 'multiple'::character varying])::text[])))",
  "CHECK (((type)::text = ANY (ARRAY[('single'::character varying)::text, ('multiple'::character varying)::text])))"
];
const normalizedConstraints=rows=>rows.map(r=>r.relname==='questions'&&r.conname==='chk_question_type'&&questionDefinitions.includes(r.definition)
  ?{...r,definition:'CHECK type in single/multiple (known PG14 deparse equivalence)'}:r);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let stage='config';
function privateFile(file) {
  const p=fs.realpathSync(file);
  assert.ok(p.startsWith(privateRoot+'/') && !(fs.statSync(p).mode&0o077),'PRIVATE_CONFIG_REQUIRED');
  return JSON.parse(fs.readFileSync(p,'utf8'));
}
function docker(args,options={}) {
  return execFileSync('docker',args,{encoding:'utf8',maxBuffer:16*1024*1024,stdio:['pipe','pipe','pipe'],...options});
}
async function main() {
  const cfg=privateFile(process.argv[2]),source=privateFile(cfg.sourceFixtureFile);
  const srcUrl=new URL(source.databaseUrl),schema=source.schema;
  assert.equal(cfg.sourceContainer,'edutrack-s7-tu-d0');
  assert.ok(/^edutrack-s7-tu-recovery-[a-z0-9-]{1,32}$/.test(cfg.targetContainer));
  assert.ok(/^s7_tu_[a-z0-9_]{1,25}$/.test(schema));
  assert.ok(['postgres:','postgresql:'].includes(srcUrl.protocol));
  assert.equal(srcUrl.search,'');
  assert.equal(srcUrl.hostname,'127.0.0.1');assert.equal(srcUrl.pathname,'/edutrack_s7_test');
  assert.equal(decodeURIComponent(srcUrl.username),'s7_owner');
  const output=path.resolve(cfg.outputDirectory),parent=fs.realpathSync(path.dirname(output));
  assert.equal(parent,privateRoot);assert.ok(output.startsWith(privateRoot+'/'));
  const info=JSON.parse(docker(['inspect',cfg.sourceContainer]))[0];
  assert.equal(info.State.Running,true);
  assert.ok(info.HostConfig.PortBindings['5432/tcp'].some(p=>p.HostIp==='127.0.0.1' && p.HostPort===srcUrl.port));
  try {docker(['inspect',cfg.targetContainer]);throw new Error('TARGET_ALREADY_EXISTS');}
  catch(error) {if(error.status!==1) throw error;}
  const dependencyRoot=process.env.S7_BACKEND_DIR||path.join(root,'backend');
  const {Pool}=require(path.join(dependencyRoot,'node_modules/pg'));
  const options=`-c search_path=${schema},public -c timezone=UTC`;
  const pools=[],makePool=url=>{const p=new Pool({connectionString:url,options,max:5});pools.push(p);return p;};
  const sourcePool=makePool(source.databaseUrl);
  let targetCreated=false,server,defaultPool;
  const roleColumns='rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls,rolconnlimit,rolvaliduntil,rolconfig';
  async function inventory(pool,roles) {
    const client=await pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const tables=(await client.query('SELECT tablename FROM pg_tables WHERE schemaname=current_schema() ORDER BY tablename')).rows;
      assert.equal(tables.length,16);
      const data=[];
      for(const {tablename} of tables) {
        const rows=(await client.query(`SELECT to_jsonb(t)::text AS row FROM ${quote(tablename)} t ORDER BY to_jsonb(t)::text`)).rows;
        data.push({table:tablename,count:rows.length,sha256:digest(JSON.stringify(rows))});
      }
      const objects=(await client.query(`SELECT c.relname,c.relkind,pg_get_userbyid(c.relowner) AS owner
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=current_schema() ORDER BY c.relname`)).rows;
      const schemaOwner=(await client.query('SELECT pg_get_userbyid(nspowner) AS owner FROM pg_namespace WHERE nspname=current_schema()')).rows[0].owner;
      const tableAcl=(await client.query(`SELECT c.relname,CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END AS grantee,
        pg_get_userbyid(a.grantor) AS grantor,a.privilege_type,a.is_grantable FROM pg_class c
        JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl,acldefault('r',c.relowner))) a
        WHERE n.nspname=current_schema() AND c.relkind='r' ORDER BY 1,2,3,4,5`)).rows;
      const columnAcl=(await client.query(`SELECT c.relname,p.attname,CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END AS grantee,
        pg_get_userbyid(a.grantor) AS grantor,a.privilege_type,a.is_grantable FROM pg_class c
        JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute p ON p.attrelid=c.oid
        CROSS JOIN LATERAL aclexplode(p.attacl) a WHERE n.nspname=current_schema() AND p.attnum>0 AND NOT p.attisdropped ORDER BY 1,2,3,4,5,6`)).rows;
      const schemaAcl=(await client.query(`SELECT CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END AS grantee,
        pg_get_userbyid(a.grantor) AS grantor,a.privilege_type,a.is_grantable FROM pg_namespace n
        CROSS JOIN LATERAL aclexplode(COALESCE(n.nspacl,acldefault('n',n.nspowner))) a WHERE n.nspname=current_schema() ORDER BY 1,2,3,4`)).rows;
      const roleAttributes=(await client.query(`SELECT ${roleColumns} FROM pg_roles WHERE rolname=ANY($1) ORDER BY rolname`,[roles])).rows;
      const memberships=(await client.query(`SELECT pg_get_userbyid(roleid) AS role,pg_get_userbyid(member) AS member,admin_option FROM pg_auth_members
        WHERE pg_get_userbyid(roleid)=ANY($1) OR pg_get_userbyid(member)=ANY($1) ORDER BY 1,2`,[roles])).rows;
      const defaults=(await client.query(`SELECT pg_get_userbyid(d.defaclrole) AS role,d.defaclobjtype,d.defaclacl::text FROM pg_default_acl d
        JOIN pg_namespace n ON n.oid=d.defaclnamespace WHERE n.nspname=current_schema() ORDER BY 1,2,3`)).rows;
      const indexes=(await client.query('SELECT indexname,indexdef FROM pg_indexes WHERE schemaname=current_schema() ORDER BY indexname')).rows;
      const constraints=(await client.query(`SELECT c.relname,p.conname,p.contype,p.convalidated,p.condeferrable,p.condeferred,pg_get_constraintdef(p.oid) AS definition FROM pg_constraint p
        JOIN pg_class c ON c.oid=p.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=current_schema() ORDER BY 1,2`)).rows;
      const columns=(await client.query(`SELECT c.relname,a.attname,format_type(a.atttypid,a.atttypmod) AS type,a.attnotnull,a.attidentity,a.attgenerated,
        pg_get_expr(d.adbin,d.adrelid) AS default_value FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        JOIN pg_attribute a ON a.attrelid=c.oid LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
        WHERE n.nspname=current_schema() AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped ORDER BY c.relname,a.attnum`)).rows;
      await client.query('ROLLBACK');return {data,objects,schemaOwner,tableAcl,columnAcl,schemaAcl,roleAttributes,memberships,defaults,indexes,constraints,columns};
    } finally {await client.query('ROLLBACK');client.release();}
  }
  try {
    stage='source_preflight';
    const roles=(await sourcePool.query(`SELECT ${roleColumns} FROM pg_roles WHERE rolname !~ '^pg_' ORDER BY rolname`)).rows;
    assert.ok(roles.every(r=>r.rolname==='s7_owner'||/^s7_tu_[a-z0-9_]+_(runtime|operator)$/.test(r.rolname)));
    assert.ok(roles.every(r=>r.rolconfig===null));
    assert.equal((await sourcePool.query('SELECT count(*)::int AS n FROM pg_db_role_setting')).rows[0].n,0);
    const roleNames=roles.map(r=>r.rolname),runtimeRole=schema+'_runtime',operatorRole=schema+'_operator';
    assert.ok(roleNames.includes(runtimeRole)&&roleNames.includes(operatorRole));
    const dbInfo=(await sourcePool.query('SELECT pg_get_userbyid(datdba) AS owner,datacl FROM pg_database WHERE datname=current_database()')).rows[0];
    assert.equal(dbInfo.owner,'s7_owner');assert.equal(dbInfo.datacl,null);
    const {preflight}=require(path.join(root,'backend/scripts/lib/analytics-db-preflight'));
    const sourcePreflight=await preflight(sourcePool,{runtimeRole,snapshotRole:operatorRole});assert.equal(sourcePreflight.status,'PASS');
    const before=await inventory(sourcePool,roleNames),startedAt=new Date().toISOString();
    fs.mkdirSync(output,{mode:0o700});
    const save=(name,text)=>fs.writeFileSync(path.join(output,name),text,{mode:0o600,flag:'wx'});
    const rootPassword=randomBytes(24).toString('hex');
    save('target.env',`POSTGRES_USER=recovery_admin\nPOSTGRES_DB=edutrack_s7_recovery_test\nPOSTGRES_PASSWORD=${rootPassword}\nPOSTGRES_INITDB_ARGS=--auth-host=scram-sha-256 --auth-local=scram-sha-256\n`);
    stage='backup';
    const dump=path.join(output,'schema.dump'),fd=fs.openSync(dump,'wx',0o600);
    try {docker(['exec',cfg.sourceContainer,'pg_dump','-U','s7_owner','-d','edutrack_s7_test',`--schema=${schema}`,'--format=custom'],{stdio:['ignore',fd,'pipe']});}
    finally {fs.closeSync(fd);}
    const roleSql=docker(['exec',cfg.sourceContainer,'pg_dumpall','-U','s7_owner','--roles-only','--no-role-passwords']);
    assert.ok(!/\bPASSWORD\s+'/i.test(roleSql));save('roles-without-passwords.sql',roleSql);
    const afterBackup=await inventory(sourcePool,roleNames);assert.deepEqual(afterBackup,before);
    stage='new_target';
    docker(['run','--detach','--name',cfg.targetContainer,'--env-file',path.join(output,'target.env'),'-p','127.0.0.1::5432',info.Image]);targetCreated=true;
    let ready=false;
    for(let n=0;n<60;n++) {
      try {docker(['exec',cfg.targetContainer,'pg_isready','-h','127.0.0.1','-U','recovery_admin','-d','edutrack_s7_recovery_test']);ready=true;break;} catch(_) {await wait(500);}
    }
    assert.ok(ready,'TARGET_STARTUP_FAILED');
    const targetInfo=JSON.parse(docker(['inspect',cfg.targetContainer]))[0],binding=targetInfo.NetworkSettings.Ports['5432/tcp'][0];
    assert.equal(binding.HostIp,'127.0.0.1');assert.equal(targetInfo.Image,info.Image);
    const psql='PGPASSWORD="$POSTGRES_PASSWORD" exec psql -X -h 127.0.0.1 -U recovery_admin -d edutrack_s7_recovery_test --set=ON_ERROR_STOP=1';
    stage='restore_roles';docker(['exec','-i',cfg.targetContainer,'sh','-c',psql],{input:roleSql});
    const adminUrl=new URL(`postgresql://recovery_admin@127.0.0.1:${binding.HostPort}/edutrack_s7_recovery_test`);adminUrl.password=rootPassword;
    const admin=makePool(adminUrl.toString());
    await admin.query('ALTER DATABASE edutrack_s7_recovery_test OWNER TO s7_owner');
    const connections={};
    for(const r of roles.filter(r=>r.rolcanlogin)) {
      const password=randomBytes(24).toString('hex');
      const sql=(await admin.query("SELECT format('ALTER ROLE %I PASSWORD %L',$1::text,$2::text) AS sql",[r.rolname,password])).rows[0].sql;
      await admin.query(sql);
      const url=new URL(adminUrl);url.username=r.rolname;url.password=password;
      if(r.rolname==='s7_owner') connections.owner=url.toString();
      if(r.rolname===runtimeRole) connections.runtime=url.toString();
      if(r.rolname===operatorRole) connections.operator=url.toString();
    }
    stage='restore_schema_with_acl';
    const restore='PGPASSWORD="$POSTGRES_PASSWORD" exec pg_restore -h 127.0.0.1 -U recovery_admin --dbname=edutrack_s7_recovery_test --exit-on-error';
    const input=fs.openSync(dump,'r');
    try {docker(['exec','-i',cfg.targetContainer,'sh','-c',restore],{stdio:[input,'pipe','pipe']});} finally {fs.closeSync(input);}
    const owner=makePool(connections.owner),runtime=makePool(connections.runtime),operator=makePool(connections.operator);
    save('restored-private.json',JSON.stringify({...source,databaseUrl:connections.owner,connections,pgOptions:options},null,2)+'\n');
    stage='compare_restored_catalog_and_data';
    const restored=await inventory(owner,roleNames);
    for(const key of Object.keys(before)) {
      try {assert.deepEqual(key==='constraints'?normalizedConstraints(restored[key]):restored[key],key==='constraints'?normalizedConstraints(before[key]):before[key]);}
      catch(error) {save('catalog-difference.json',JSON.stringify({part:key,source:before[key],target:restored[key]},null,2));error.recoveryPart=key;throw error;}
    }
    const targetPreflight=await preflight(owner,{runtimeRole,snapshotRole:operatorRole});assert.equal(targetPreflight.status,'PASS');
    const questionProbe=await runtime.connect();
    try {
      await questionProbe.query('BEGIN');
      const id=(await questionProbe.query('SELECT id FROM questions ORDER BY id LIMIT 1')).rows[0].id;
      for(const type of ['single','multiple','invalid']) {
        await questionProbe.query('SAVEPOINT question_type_probe');
        if(type==='invalid') await assert.rejects(()=>questionProbe.query('UPDATE questions SET type=$1 WHERE id=$2',[type,id]),e=>e.code==='23514');
        else await questionProbe.query('UPDATE questions SET type=$1 WHERE id=$2',[type,id]);
        await questionProbe.query('ROLLBACK TO SAVEPOINT question_type_probe');
      }
    } finally {await questionProbe.query('ROLLBACK');questionProbe.release();}
    const refusals=[];
    for(const [pool,label,sql] of [[runtime,'runtime_cannot_update_audit',"UPDATE audit_logs SET action='probe' WHERE false"],
      [operator,'operator_cannot_update_snapshot','UPDATE analytics_snapshots SET metric_value=0 WHERE false'],
      [operator,'operator_cannot_update_course_title',"UPDATE courses SET title='probe' WHERE false"]]) {
      await assert.rejects(()=>pool.query(sql),error=>error.code==='42501');refusals.push({check:label,sqlstate:'42501'});
    }
    stage='restored_application_smoke';
    process.env.DATABASE_URL=connections.runtime;process.env.PGOPTIONS=options;process.env.DATABASE_TRANSPORT='tcp';
    const {createApp,pool:unused}=require(path.join(root,'backend/index'));defaultPool=unused;
    const {createTokenService}=require(path.join(root,'backend/services/token.service'));
    const app=createApp({db:runtime,tokenService:createTokenService({accessSecret:randomBytes(32).toString('hex'),refreshSecret:randomBytes(32).toString('hex')}),progressLogger:{info(){},warn(){}}});
    server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
    const base=`http://127.0.0.1:${server.address().port}/api/v1`;
    const smoke=[];
    async function request(label,method,route,body,token,expected=200) {
      const response=await fetch(base+route,{method,redirect:'error',signal:AbortSignal.timeout(30000),headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});
      assert.equal(response.status,expected,label);smoke.push({check:label,http:response.status});return response.json();
    }
    const student=source.accounts.find(a=>a.role==='student'),teacher=source.accounts.find(a=>a.role==='instructor');
    const token=async a=>(await request('login_'+a.role,'POST','/auth/login',{email:a.email,password:a.password})).accessToken;
    const studentToken=await token(student),teacherToken=await token(teacher),course=student.courses[0];
    assert.equal(course.id,teacher.courses[0].id);
    const mine=await request('my_courses','GET','/me/courses',null,studentToken);assert.ok(mine.items.some(c=>c.id===course.id));
    const detail=await request('own_progress_read','GET',`/courses/${course.id}`,null,studentToken);assert.equal(detail.isEnrolled,true);
    assert.ok(detail.modules.some(m=>m.lessons.some(l=>l.id===course.lessonId&&l.progress)));
    const {captureDailySnapshot}=require(path.join(root,'backend/services/analytics-snapshot.service'));
    const day=source.asOf.slice(0,10),first=await captureDailySnapshot(operator,course.id,day);assert.equal(first.created,true);assert.equal(first.items.length,6);
    const frozenRows=async()=>(await operator.query('SELECT id::text,metric_type,metric_value::text,created_at::text FROM analytics_snapshots WHERE course_id=$1 ORDER BY metric_type',[course.id])).rows;
    const firstFrozen=await frozenRows();
    const analytics=()=>request('basic_analytics','GET',`/courses/${course.id}/analytics`,null,teacherToken);
    const oldLive=await analytics();
    const sessionId=randomUUID(),watchRoute=`/lessons/${course.lessonId}/watch-sessions`;
    await request('watch_start','POST',watchRoute,{sessionId},studentToken);const ack=Date.now();await wait(3100);
    const counter=Math.floor((Date.now()-ack)/10)/100;
    await request('progress_write','POST',`/lessons/${course.lessonId}/progress`,{watchedSeconds:3},studentToken);
    const body={sessionWatchSeconds:counter,currentTime:Math.floor(counter),ended:true};
    const saved=await request('watch_update','PUT',watchRoute+'/'+sessionId,body,studentToken);
    const retried=await request('watch_retry','PUT',watchRoute+'/'+sessionId,body,studentToken);
    assert.equal(saved.sessionWatchSeconds,counter);assert.equal(retried.sessionWatchSeconds,saved.sessionWatchSeconds);
    const newLive=await analytics();assert.ok(Math.abs((newLive.totalWatchTime-oldLive.totalWatchTime)-counter)<0.001);
    for(const status of ['draft','published']) await request('course_'+status,'PATCH',`/courses/${course.id}`,{status},teacherToken);
    const audit=(await owner.query('SELECT actor_id,action FROM audit_logs WHERE resource_id=$1 ORDER BY created_at,id',[course.id])).rows;
    assert.deepEqual(audit.map(a=>a.action),['course.unpublished','course.published']);assert.ok(audit.every(a=>a.actor_id===teacher.id));
    const frozen=await captureDailySnapshot(operator,course.id,day);assert.equal(frozen.created,false);assert.deepEqual(frozen.items,first.items);
    assert.deepEqual(await frozenRows(),firstFrozen);
    const finalPreflight=await preflight(owner,{runtimeRole,snapshotRole:operatorRole});assert.equal(finalPreflight.status,'PASS');
    assert.deepEqual(await inventory(sourcePool,roleNames),before); // Only target was mutated.
    stage='report';
    const report={status:'LOCAL_RECOVERY_DRILL_PASS',startedAt,finishedAt:new Date().toISOString(),node:process.version,
      sourceSha:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),scriptSha256:digest(fs.readFileSync(__filename)),scriptCommittedAtExecution:false,
      sourceProductBaseline:source.sourceSha,postgres:sourcePreflight.environment.postgres_version,
      dockerImageId:info.Image,isolatedTarget:true,schema,backup:{schemaSha256:digest(fs.readFileSync(dump)),roleSqlSha256:digest(roleSql),postgresRolePasswordHashesIncluded:false,applicationPasswordHashesIncluded:true,ownerAclPreserved:true},
      sourceUnchanged:true,restoredBeforeSmoke:restored,preflight:{source:sourcePreflight,targetBefore:targetPreflight,targetAfter:finalPreflight},refusals,httpSmoke:smoke,
      constraintDeparse:{constraint:'questions.chk_question_type',source:before.constraints.find(c=>c.relname==='questions'&&c.conname==='chk_question_type').definition,target:restored.constraints.find(c=>c.relname==='questions'&&c.conname==='chk_question_type').definition,onlyKnownEquivalentFormsAllowed:true,accepted:['single','multiple'],invalidRejectedSqlstate:'23514',probeChangesRolledBack:true},
      snapshot:{firstCreated:first.created,retryCreated:frozen.created,rows:6,idValueCreatedAtUnchanged:true},watch:{counterSeconds:counter,liveDeltaSeconds:newLive.totalWatchTime-oldLive.totalWatchTime,retryDidNotDoubleCount:true},
      audit:{actions:audit.map(a=>a.action),actorMatchesJwt:true},limitations:['Synthetic schema-scoped backup; not full database or cloud recovery.','PostgreSQL role password hashes were omitted and credentials rotated privately; application users.password_hash remains in the private schema dump.','Source membership/default ACL sets may be empty; their equality does not exercise every possible grant topology.','Extensions outside selected schema, PITR, RPO/RTO targets and shared deployment not accepted.','Sprint 7 API security and 1000-VU load not tested.'],sharedRolloutPerformed:false,issue50Complete:false};
    console.log(JSON.stringify(report,null,2));
  } finally {
    if(server) await new Promise(resolve=>server.close(resolve));
    if(defaultPool) await defaultPool.end();
    for(const pool of pools.reverse()) await pool.end();
    if(targetCreated) docker(['stop',cfg.targetContainer]);
  }
}
main().catch(error=>{console.error(JSON.stringify({status:'LOCAL_RECOVERY_DRILL_FAILED',stage,part:/^[a-zA-Z]{1,30}$/.test(error.recoveryPart||'')?error.recoveryPart:undefined,code:/^[A-Z0-9_]{1,40}$/.test(error.code||'')?error.code:'CHECK_FAILED',privateDetailsPrinted:false}));process.exitCode=1;});
