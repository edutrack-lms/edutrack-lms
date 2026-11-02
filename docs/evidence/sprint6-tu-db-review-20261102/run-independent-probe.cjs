const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const root = process.env.EDUTRACK_REVIEW_ROOT || process.cwd();
const out = process.env.EDUTRACK_REVIEW_OUT || path.join(root, 'review-output');
const expectedSha = '01a3c63f35b0c4ca36d8214911a712592a663925';
const url = process.env.ANALYTICS_TEST_DATABASE_URL;
if (!url || !['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname)) throw new Error('LOCAL_TEST_DATABASE_REQUIRED');
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),expectedSha);
for (const key of ['DATABASE_URL','ANALYTICS_TEST_DATABASE_URL','QUIZ_TEST_DATABASE_URL','PROGRESS_TEST_DATABASE_URL','VIDEO_TEST_DATABASE_URL','TEST_DATABASE_URL']) process.env[key]=url;
process.env.CI='false'; process.env.DATABASE_TRANSPORT='tcp';
const { Pool } = require(path.join(root,'backend/node_modules/pg'));
const { createTechnicalFixture } = require(path.join(root,'backend/scripts/lib/sprint6-db-fixture'));
const { preflight } = require(path.join(root,'backend/scripts/lib/analytics-db-preflight'));
const { createApp, pool: defaultPool } = require(path.join(root,'backend/index'));
const { createTokenService } = require(path.join(root,'backend/services/token.service'));
const { captureDailySnapshot } = require(path.join(root,'backend/services/analytics-snapshot.service'));
const { deleteContent } = require(path.join(root,'backend/services/content-history.service'));
const q = value => '"'+value.replaceAll('"','""')+'"';
const schema = 's6_tu_'+randomUUID().replaceAll('-','');
const runtimeRole = schema+'_r', operatorRole = schema+'_o', parentRole=schema+'_p';
const options=`-c search_path=${schema},public -c statement_timeout=10000`;
const owner=new Pool({connectionString:url,options});
let runtime,operator,operatorConnection,server,fixture,roleBaseline,phase='setup';
const checks=[],privateValues=[],roles=[];
const record=(name,details={})=>checks.push({name,status:'PASS',...details});
const pools=[];
const rolesCheck = async()=>preflight(owner,{runtimeRole,snapshotRole:operatorRole});
async function expectDenied(pool,sql) { await assert.rejects(pool.query(sql),{code:'42501'}); }
function gate(pool,marker) {
    let reachedResolve,resumeResolve;
    const reached=new Promise(r=>reachedResolve=r), resume=new Promise(r=>resumeResolve=r);
    return {reached,resume:resumeResolve,db:{connect:async()=>{
        const c=await pool.connect();const pid=(await c.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
        let paused=false;
        return {query:async(...args)=>{const result=await c.query(...args);
            if (!paused && typeof args[0]==='string' && args[0].includes(marker)) {paused=true;reachedResolve(pid);await resume;}
            return result;},release:e=>c.release(e)};
    }}};
}
function identified(pool) {
    let done;const connected=new Promise(r=>done=r);
    return {connected,db:{connect:async()=>{const c=await pool.connect();done((await c.query('SELECT pg_backend_pid() AS pid')).rows[0].pid);return c;}}};
}
async function timed(p) {let timer;try{return await Promise.race([p,new Promise((_,r)=>timer=setTimeout(()=>r(new Error('GATE_TIMEOUT')),15000))]);}finally{clearTimeout(timer);}}
async function blocked(waiter,holder) {
    const deadline=Date.now()+5000;
    while(Date.now()<deadline) {
        if((await owner.query('SELECT $2::int=ANY(pg_blocking_pids($1)) AS yes',[waiter,holder])).rows[0].yes)return;
        await delay(10);
    }
    assert.fail('Competing operation did not block on the PostgreSQL lock');
}
async function main() {
    try {
        await owner.query(`CREATE SCHEMA ${q(schema)}`);
        for(const f of fs.readdirSync(path.join(root,'migrations')).filter(f=>f.endsWith('.sql')).sort())
            await owner.query(fs.readFileSync(path.join(root,'migrations',f),'utf8'));
        for(const role of [runtimeRole,operatorRole]) {
            const password=randomBytes(24).toString('hex');privateValues.push(password);
            const sql=(await owner.query("SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L',$1::text,$2::text) AS sql",[role,password])).rows[0].sql;
            await owner.query(sql);roles.push(role);
            const connection=new URL(url);connection.username=role;connection.password=password;
            const pool=new Pool({connectionString:connection.toString(),options});pools.push(pool);
            if(role===runtimeRole)runtime=pool;else {operator=pool;operatorConnection=connection.toString();}
        }
        const business=['users','courses','modules','lessons','video_assets','enrollments','quizzes','questions','options','submissions','answers','answer_options','lesson_progress'];
        await owner.query(`GRANT SELECT,INSERT,UPDATE,DELETE ON ${business.map(q).join(',')} TO ${q(runtimeRole)}`);
        const grants=fs.readFileSync(path.join(root,'scripts/sql/grant-sprint6-access.sql'),'utf8')
            .split('\n').filter(l=>!l.startsWith('\\')).join('\n')
            .replaceAll(':"target_schema"',q(schema)).replaceAll(':"runtime_role"',q(runtimeRole)).replaceAll(':"snapshot_role"',q(operatorRole));
        await owner.query(grants);
        roleBaseline=await rolesCheck();assert.equal(roleBaseline.status,'PASS');assert.equal(roleBaseline.permissionsChecked,true);
        assert.equal(roleBaseline.environment.read_only,'on');record('effective_preflight_baseline', {roles:[runtimeRole,operatorRole]});
        const actual=[];
        for(const pool of [runtime,operator]) actual.push((await pool.query(`SELECT current_user,r.rolcanlogin,r.rolsuper,r.rolcreatedb,r.rolcreaterole,r.rolbypassrls FROM pg_roles r WHERE r.rolname=current_user`)).rows[0]);
        assert.ok(actual.every(r=>r.rolcanlogin&&!r.rolsuper&&!r.rolcreatedb&&!r.rolcreaterole&&!r.rolbypassrls));
        record('actual_login_connections_are_non_admin',{roles:actual});
        fixture=await createTechnicalFixture(owner,{tag:'S6-TU-INDEPENDENT-20261102',sourceSha:expectedSha});
        privateValues.push(...fixture.credentials.map(r=>r.password));
        phase='CLI smoke';
        const cliEnv={...process.env,PGOPTIONS:`-c search_path=${schema},public -c statement_timeout=10000`};
        const cliPreflight=JSON.parse(execFileSync(process.execPath,['backend/scripts/preflight-analytics-db.js',
            '--runtime-role',runtimeRole,'--snapshot-role',operatorRole],{cwd:root,env:cliEnv,encoding:'utf8'}));
        assert.equal(cliPreflight.status,'PASS');assert.equal(cliPreflight.permissionsChecked,true);
        record('owner_preflight_CLI_checks_actual_runtime_and_operator');
        const cli=()=>JSON.parse(execFileSync(process.execPath,['backend/scripts/capture-analytics.js',
            fixture.safeReport.cases[0].courseId,'2026-11-01'],{cwd:root,env:{...cliEnv,DATABASE_URL:operatorConnection},encoding:'utf8'}));
        const firstCli=cli(),retryCli=cli();assert.equal(firstCli.created,true);assert.equal(retryCli.created,false);
        assert.equal(firstCli.items.length,6);assert.deepEqual(firstCli.items,retryCli.items);
        record('restricted_operator_capture_CLI_create_and_retry_on_separate_period_label');
        phase='API runtime';
        const tokenService=createTokenService({accessSecret:randomBytes(32).toString('hex'),refreshSecret:randomBytes(32).toString('hex')});
        server=createApp({db:runtime,tokenService,progressLogger:{info(){},warn(){}}}).listen(0,'127.0.0.1');
        await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
        const base=`http://127.0.0.1:${server.address().port}`;
        async function request(method,route,body,token) {
            const response=await fetch(base+'/api/v1'+route,{method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
            return {status:response.status,body:response.status===204?null:await response.json()};
        }
        assert.equal((await fetch(base+'/health')).status,200);record('health_via_runtime');
        const tokens={};
        for(const a of fixture.credentials) {
            const result=await request('POST','/auth/login',{email:a.email,password:a.password});
            assert.equal(result.status,200);tokens[a.email]=result.body.accessToken;
            privateValues.push(result.body.accessToken,result.body.refreshToken);record('real_fixture_login',{role:a.role});
        }
        const manifest=fixture.safeReport;
        const actor={id:manifest.accounts[0].id,role:'instructor'};
        const teacher=tokens[manifest.accounts[0].email],student=tokens[manifest.accounts[1].email];
        const captured=[];
        for(const sample of manifest.cases) {
            const response=await request('GET','/courses/'+sample.courseId+'/analytics',undefined,teacher);
            assert.equal(response.status,200);
            for(const [key,value] of Object.entries(sample.initialSyntheticExpected))assert.equal(response.body[key],value);
            record('runtime_metrics_match_technical_fixture',{courseId:sample.courseId});
            const results=await Promise.all(Array.from({length:3},()=>captureDailySnapshot(operator,sample.courseId,'2026-11-02')));
            assert.equal(results.filter(r=>r.created).length,1);assert.equal(results[0].items.length,6);
            for(const result of results)assert.deepEqual(result.items,results[0].items);
            for(const [key,value]of Object.entries(sample.initialSyntheticExpected)) {
                const raw=results[0].items.find(r=>r.metric_type===key).metric_value;
                assert.equal(raw===null?null:Number(raw),value);
            }
            record('restricted_operator_concurrent_six_metric_capture',{courseId:sample.courseId});captured.push(results[0]);
        }
        const benchmark=manifest.cases[2],video=benchmark.lessons.find(r=>r.type==='video');
        const beforeProgress=(await owner.query('SELECT to_jsonb(p) AS row FROM lesson_progress p ORDER BY p.id')).rows;
        const session=randomUUID(),route='/lessons/'+video.id+'/watch-sessions';
        assert.equal((await request('POST',route,{sessionId:session},student)).status,200);record('runtime_watch_session_start');
        await owner.query("UPDATE watch_sessions SET tracking_started_at=clock_timestamp()-interval '60 seconds' WHERE id=$1",[session]);
        for(const counter of [10,20,30,20,30])assert.equal((await request('PUT',route+'/'+session,{sessionWatchSeconds:counter,currentTime:108},student)).status,200);
        assert.equal(Number((await owner.query('SELECT session_watch_seconds FROM watch_sessions WHERE id=$1',[session])).rows[0].session_watch_seconds),30);
        assert.deepEqual((await owner.query('SELECT to_jsonb(p) AS row FROM lesson_progress p ORDER BY p.id')).rows,beforeProgress);
        record('runtime_watch_MAX_retry_out_of_order_preserves_progress');
        const live=await request('GET','/courses/'+benchmark.courseId+'/analytics',undefined,teacher);
        assert.equal(live.body.totalWatchTime,70);record('live_watch_sum_changed_40_to_70');
        const retry=await captureDailySnapshot(operator,benchmark.courseId,'2026-11-02');
        assert.equal(retry.created,false);assert.deepEqual(retry.items,captured[2].items);record('retry_preserves_all_frozen_ids_values_timestamps');
        const next=await captureDailySnapshot(operator,benchmark.courseId,'2026-11-03');
        assert.equal(Number(next.items.find(r=>r.metric_type==='totalWatchTime').metric_value),70);record('new_period_label_captures_current_state_not_scheduler');
        phase='audit rollback';
        const disposable=(await owner.query("INSERT INTO courses(title,instructor_id) VALUES('Audit rollback probe',$1) RETURNING id",[actor.id])).rows[0].id;
        await owner.query(`CREATE FUNCTION s6_reject_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.resource_id='${disposable}'::uuid THEN RAISE EXCEPTION 'synthetic audit failure'; END IF; RETURN NEW; END $$`);
        await owner.query('CREATE TRIGGER s6_reject_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION s6_reject_audit()');
        assert.equal((await request('DELETE','/courses/'+disposable,undefined,teacher)).status,500);
        assert.equal((await owner.query('SELECT id FROM courses WHERE id=$1',[disposable])).rowCount,1);record('runtime_audit_failure_rolls_back_API_course_delete');
        await owner.query('DROP TRIGGER s6_reject_audit ON audit_logs; DROP FUNCTION s6_reject_audit()');
        assert.equal((await request('DELETE','/courses/'+disposable,undefined,teacher)).status,204);
        const retained=(await owner.query('SELECT actor_id,action,resource_id FROM audit_logs WHERE resource_id=$1',[disposable])).rows;
        assert.deepEqual(retained,[{actor_id:actor.id,action:'course.deleted',resource_id:disposable}]);record('runtime_audit_insert_retained_after_delete');
        phase='privilege negatives';
        for(const sql of ["UPDATE audit_logs SET action='tampered'",'DELETE FROM audit_logs','TRUNCATE audit_logs'])await expectDenied(runtime,sql);
        record('runtime_cannot_update_delete_truncate_audit');
        for(const sql of ['UPDATE analytics_snapshots SET metric_value=0','DELETE FROM analytics_snapshots','TRUNCATE analytics_snapshots'])await expectDenied(operator,sql);
        await expectDenied(operator,"UPDATE courses SET title='tampered'");record('operator_cannot_mutate_snapshot_or_course_title');
        const spare=(await owner.query("INSERT INTO courses(title,instructor_id) VALUES('PK capability proof',$1) RETURNING id",[actor.id])).rows[0].id;
        const changedId=randomUUID();assert.equal((await operator.query('UPDATE courses SET id=$1 WHERE id=$2',[changedId,spare])).rowCount,1);
        record('operator_UPDATE_id_is_real_write_capability',{previousId:spare,newId:changedId});
        await owner.query(`CREATE ROLE ${q(parentRole)} NOLOGIN; GRANT USAGE ON SCHEMA ${q(schema)} TO ${q(parentRole)}`);roles.push(parentRole);
        for(const mode of ['direct','PUBLIC','inherited','NOINHERIT']) {
            for(const [kind,role,connection,table,column]of [['runtime',runtimeRole,runtime,'audit_logs','action'],['snapshot',operatorRole,operator,'analytics_snapshots','metric_value'],['snapshot',operatorRole,operator,'courses','title']]) {
                const target=mode==='PUBLIC'?'PUBLIC':q(mode==='direct'?role:parentRole);
                if(['inherited','NOINHERIT'].includes(mode))await owner.query(`GRANT ${q(parentRole)} TO ${q(role)}`);
                if(mode==='NOINHERIT')await owner.query(`ALTER ROLE ${q(role)} NOINHERIT`);
                await owner.query(`GRANT UPDATE(${q(column)}) ON ${q(table)} TO ${target}`);
                const report=await rolesCheck();assert.equal(report.status,'FAIL');
                const selected=report.roles.find(r=>r.kind===kind);assert.equal(selected.status,'FAIL');
                const connectionClient=await connection.connect();
                try {await connectionClient.query('BEGIN');if(['inherited','NOINHERIT'].includes(mode))await connectionClient.query(`SET LOCAL ROLE ${q(parentRole)}`);
                    const value=column==='metric_value'?'999':"'tampered'";
                    assert.ok((await connectionClient.query(`UPDATE ${q(table)} SET ${q(column)}=${value}`)).rowCount>0);
                } finally {await connectionClient.query('ROLLBACK');connectionClient.release();}
                record('polluted_column_grant_is_executable_and_checker_FAIL',{mode,kind,table,column,failedChecks:selected.checks.filter(c=>!c.pass).map(c=>c.name)});
                await owner.query(`REVOKE UPDATE(${q(column)}) ON ${q(table)} FROM ${target}`);
                if(mode==='NOINHERIT')await owner.query(`ALTER ROLE ${q(role)} INHERIT`);
                if(['inherited','NOINHERIT'].includes(mode))await owner.query(`REVOKE ${q(parentRole)} FROM ${q(role)}`);
                assert.equal((await rolesCheck()).status,'PASS');
            }
        }
        await owner.query(`GRANT UPDATE ON courses TO ${q(operatorRole)}`);assert.equal((await rolesCheck()).status,'FAIL');
        await owner.query(`REVOKE UPDATE ON courses FROM ${q(operatorRole)}; GRANT UPDATE(id) ON courses TO ${q(operatorRole)}`);
        assert.equal((await rolesCheck()).status,'PASS');record('whole_table_course_UPDATE_rejected_id_only_baseline_restored');
        phase='capture/delete lock races';
        for(const captureFirst of [true,false]) {
            const course=(await owner.query("INSERT INTO courses(title,instructor_id,status) VALUES($1,$2,'published') RETURNING id",[captureFirst?'Capture first':'Delete first',actor.id])).rows[0].id;
            const locked=gate(captureFirst?operator:runtime,captureFirst?'FROM courses WHERE id=$1 FOR SHARE':'DELETE FROM courses WHERE id=$1');
            const second=identified(captureFirst?runtime:operator);
            const first=captureFirst?captureDailySnapshot(locked.db,course,'2026-11-02'):deleteContent(locked.db,'course',course,actor);
            const firstOutcome=first.then(value=>({value}),error=>({error}));let following;
            try {
                const holder=await timed(locked.reached);
                following=captureFirst?deleteContent(second.db,'course',course,actor):captureDailySnapshot(second.db,course,'2026-11-02');
                const outcome=following.then(value=>({value}),error=>({error}));
                await blocked(await timed(second.connected),holder);locked.resume();
                const a=await firstOutcome,b=await outcome;assert.equal(a.error,undefined);
                if(captureFirst){assert.equal(a.value.items.length,6);assert.equal(a.value.created,true);assert.equal(b.error,undefined);}
                else{assert.equal(b.value,undefined);assert.equal(b.error.code,'NOT_FOUND');}
                assert.equal((await owner.query('SELECT count(*)::int AS n FROM courses WHERE id=$1',[course])).rows[0].n,0);
                assert.equal((await owner.query('SELECT count(*)::int AS n FROM analytics_snapshots WHERE course_id=$1',[course])).rows[0].n,0);
                const audit=(await owner.query('SELECT actor_id,action FROM audit_logs WHERE resource_id=$1',[course])).rows;
                assert.deepEqual(audit,[{actor_id:actor.id,action:'course.deleted'}]);
                record(captureFirst?'operator_capture_blocks_runtime_delete_then_cascade_retains_audit':'runtime_delete_blocks_operator_capture_then_NOT_FOUND_no_partial_snapshot',{courseId:course});
            }finally{locked.resume();await Promise.allSettled([first,following].filter(Boolean));}
        }
        const environment=(await owner.query('SELECT version(),current_database() AS database,current_schema() AS schema')).rows[0];
        const report={status:'PASS',recordedAt:new Date().toISOString(),sourceSha:expectedSha,node:process.version,environment,
            scope:'Independent AI-assisted local execution; not Windows/GitHub CI/Neon/browser acceptance',
            baselinePreflight:roleBaseline,checks,technicalFixture:manifest,
            runtimeBusinessGrants:'SELECT/INSERT/UPDATE/DELETE on 13 business tables; Sprint 6 grants from reviewed template; audit INSERT only; snapshot operator separate',
            syntheticClockAdjustment:true,officialExpectedDataset:false,realBrowserTelemetry:false,
            raceDeletionUsedRestrictedRuntime:true,operatorIdWriteProven:true,sharedNeonChanged:false,credentialsIncluded:false,
            cleanup:'Isolated schema and temporary roles dropped after probe'};
        const encoded=JSON.stringify(report,null,2);assert.ok(privateValues.filter(Boolean).every(v=>!encoded.includes(v)));
        fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'restricted-roles-probe.json'),encoded+'\n');
        console.log(JSON.stringify({status:'PASS',checks:checks.length,sourceSha:expectedSha,node:process.version,credentialsPrinted:false}));
    }catch(error){console.error(JSON.stringify({status:'FAIL',phase,code:error.code||error.name,completedChecks:checks.length}));process.exitCode=1;}
    finally{
        if(server)await new Promise(resolve=>server.close(resolve));
        for(const pool of pools)await pool.end();
        await owner.query('ROLLBACK');await owner.query(`DROP SCHEMA IF EXISTS ${q(schema)} CASCADE`);
        for(const role of roles.reverse())await owner.query(`DROP ROLE IF EXISTS ${q(role)}`);
        await owner.end();await defaultPool.end();
    }
}
main().catch(error=>{console.error(JSON.stringify({status:'FAIL_CLEANUP',code:error.code||error.name}));process.exitCode=1;});
