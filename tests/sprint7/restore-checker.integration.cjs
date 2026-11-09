// Explicit local regression fixture; never uses DATABASE_URL or a shared DB.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const {verifyLocalRestore}=require('../../scripts/sprint7-verify-local-restore.cjs');
async function main() {
  const file=fs.realpathSync(process.argv[2]);assert.ok(file.startsWith('/tmp/edutrack-s7-tu-private/')&&!(fs.statSync(file).mode&0o077));
  const cfg=JSON.parse(fs.readFileSync(file,'utf8')),url=new URL(cfg.databaseUrl);
  assert.ok(['postgres:','postgresql:'].includes(url.protocol));assert.equal(url.search,'');
  assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/edutrack_s7_checker_test');
  assert.equal(cfg.container,'edutrack-s7-tu-checker-guards-20261109');
  const info=JSON.parse(execFileSync('docker',['inspect',cfg.container],{encoding:'utf8'}))[0];
  assert.equal(info.State.Running,true);assert.ok(info.NetworkSettings.Ports['5432/tcp'].some(p=>p.HostIp==='127.0.0.1'&&p.HostPort===url.port));
  const {Pool}=require(path.join(process.env.S7_BACKEND_DIR||path.join(root,'backend'),'node_modules/pg'));
  const source=new Pool({connectionString:cfg.databaseUrl,max:1}),targetUrl=new URL(url);targetUrl.pathname='/edutrack_s7_restore_test';
  const target=new Pool({connectionString:targetUrl.toString(),max:1});
  const cases=[];
  try {
    assert.equal((await source.query("SELECT count(*)::int AS n FROM pg_database WHERE datname='edutrack_s7_restore_test'")).rows[0].n,0,'Fresh dedicated fixture required; never reset an existing target.');
    await source.query('CREATE DATABASE edutrack_s7_restore_test');
    for(const pool of [source,target]) await pool.query(`CREATE SCHEMA s7_tu_checker;
      CREATE TABLE s7_tu_checker.probe(id integer PRIMARY KEY,value text NOT NULL);
      INSERT INTO s7_tu_checker.probe VALUES(1,'same');
      CREATE TABLE public.restore_guard_sentinel(id integer PRIMARY KEY,value text NOT NULL);
      INSERT INTO public.restore_guard_sentinel VALUES(42,'identical public fallback');`);
    // These schemas exist on only one side; their table contents match public
    // exactly so a missing-schema fallback could otherwise look successful.
    for(const [pool,schema] of [[source,'s7_tu_source_only'],[target,'s7_tu_target_only']]) await pool.query(`CREATE SCHEMA ${schema};CREATE TABLE ${schema}.restore_guard_sentinel(LIKE public.restore_guard_sentinel INCLUDING ALL);INSERT INTO ${schema}.restore_guard_sentinel SELECT * FROM public.restore_guard_sentinel`);
    const input={databaseUrl:cfg.databaseUrl,schema:'s7_tu_checker'};
    const positive=await verifyLocalRestore(input,{Pool});assert.equal(positive.status,'LOCAL_SCHEMA_DATA_RESTORE_MATCH');
    cases.push({case:'different_db_correct_schema_identical_data',result:'PASS'});
    async function rejected(name,options,code) {
      await assert.rejects(()=>verifyLocalRestore(options,{Pool}),e=>e.code===code);
      cases.push({case:name,result:'EXPECTED_REJECTION',code});
    }
    await rejected('same_database',{...input,databaseUrl:targetUrl.toString()},'SAME_DATABASE');
    const encoded=new URL(targetUrl);encoded.pathname='/edutrack_s7_restore_t%65st';
    await rejected('same_database_encoded_path',{...input,databaseUrl:encoded.toString()},'SAME_DATABASE');
    await rejected('missing_schema_both_sides_nonempty_identical_public',{...input,schema:'s7_tu_missing'},'SCHEMA_MISMATCH');
    await rejected('missing_source_schema_nonempty_identical_public',{...input,schema:'s7_tu_target_only'},'SCHEMA_MISMATCH');
    await rejected('missing_target_schema_nonempty_identical_public',{...input,schema:'s7_tu_source_only'},'SCHEMA_MISMATCH');
    await rejected('connection_query_redirect',{...input,databaseUrl:url.toString()+'?host=example.test'},'LOCAL_TEST_ONLY');
    await target.query("UPDATE s7_tu_checker.probe SET value='different' WHERE id=1");
    await rejected('real_data_difference_after_guards',{...input},'RESTORE_DATA_MISMATCH');
    console.log(JSON.stringify({status:'RESTORE_CHECKER_REGRESSION_PASS',node:process.version,postgres:(await source.query('SHOW server_version')).rows[0].server_version,
      checkerSha256:createHash('sha256').update(fs.readFileSync(path.join(root,'scripts/sprint7-verify-local-restore.cjs'))).digest('hex'),
      runnerSha256:createHash('sha256').update(fs.readFileSync(__filename)).digest('hex'),
      scope:'Dedicated local PostgreSQL fixture; checker guards, not full recovery or S7 feature acceptance.',passed:cases.length,failed:0,cases,positive,
      publicFallbackFixture:'Nonempty identical public tables on both databases; also identical to one-sided schema tables.',sharedEnvironmentTested:false},null,2));
  } finally {await source.end();await target.end();}
}
main().catch(()=>{console.error('RESTORE_CHECKER_INTEGRATION_FAILED; no credentials or raw database errors printed.');process.exitCode=1;});
