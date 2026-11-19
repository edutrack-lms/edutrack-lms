'use strict';
// Loads only peer-supplied rows; never derives an expected metric from product code.
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { readPrivate, readPrivateJsonSource, reservePrivate } = require('./lib/sprint7-load-evidence.cjs');
const { TABLES, validateInput, validateDatabase, requestPath, sha256, runtimeSources } = require('./lib/sprint7-official-input.cjs');
const { compareExpected } = require('./lib/sprint7-expected-comparison.cjs');
const { assertSafeDto } = require('./lib/sprint7-probe-validation.cjs');
const root = path.resolve(__dirname, '..');
const q = name => '"' + name.replaceAll('"','""') + '"';
async function main() {
  const [configFile, outputDirectory, mode, ...extra] = process.argv.slice(2);
  assert.ok(configFile && outputDirectory && !extra.length && (!mode || mode === '--technical'));
  const cfg = readPrivate(configFile), technical = mode === '--technical';
  assert.ok(path.isAbsolute(outputDirectory));
  const output = fs.realpathSync(path.dirname(outputDirectory));
  assert.ok(output !== root && !output.startsWith(root + path.sep));
  assert.ok(!fs.existsSync(outputDirectory), 'OUTPUT_MUST_BE_NEW');
  // Missing oracle is a useful pending result, not permission to create a technical fixture as official.
  if (!technical && (!cfg.expectedFile || !fs.existsSync(cfg.expectedFile))) {
    fs.mkdirSync(outputDirectory, {mode:0o700});
    const fd = reservePrivate(path.join(outputDirectory,'comparison.json'));
    fs.writeFileSync(fd, JSON.stringify(compareExpected(null,null),null,2)+'\n'); fs.closeSync(fd);
    console.log('PENDING_EXPECTED; zero assertions passed; no database opened'); process.exitCode=2; return;
  }
  // Parse, validate and hash the same guarded byte snapshot; never reopen sources mid-run.
  const expectedSource = technical ? null : readPrivateJsonSource(cfg.expectedFile);
  const expected = expectedSource?.value ?? null;
  const rawSource = readPrivateJsonSource(cfg.rawFile);
  const raw = rawSource.value, rawBytes = rawSource.bytes;
  const productSha = execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
  const input = validateInput(raw,rawBytes,expected,{technical,productSha});
  const target = validateDatabase(cfg.databaseUrl);
  const runtime=runtimeSources(root);
  assert.ok(technical||!runtime.dirty,'COMMIT_RUNTIME_SOURCE_BEFORE_OFFICIAL_COMPARISON');
  fs.mkdirSync(outputDirectory,{mode:0o700});
  const actualFd = reservePrivate(path.join(outputDirectory,'actual.private.json'));
  const reportFd = reservePrivate(path.join(outputDirectory,'comparison.json'));
  const schema = 's7_quan_official_' + randomBytes(8).toString('hex'), role = schema+'_reader';
  // Explicit test target and ephemeral secrets take precedence over inherited .env settings.
  process.env.DATABASE_URL=target.toString(); process.env.DATABASE_TRANSPORT='tcp';
  process.env.JWT_ACCESS_SECRET=randomBytes(32).toString('hex');
  process.env.JWT_REFRESH_SECRET=randomBytes(32).toString('hex');
  const { Pool } = require(path.join(root,'backend/node_modules/pg'));
  const owner = new Pool({connectionString:target.toString(),max:1,connectionTimeoutMillis:5000,
    options:'-c timezone=UTC -c statement_timeout=30000'});
  let reader, server, productPool, readerUrl, committed=false,schemaCreated=false,stage='database_identity';
  const counts = {}, actual = {version:1,productSha,rawInputSha256:input.rawInputSha256,asOf:raw.asOf,data:{api:{},db:{}}};
  try {
    const client=await owner.connect();
    try {
      assert.equal((await client.query('SELECT current_database() AS name')).rows[0].name,decodeURIComponent(target.pathname.slice(1)));
      await client.query(`CREATE SCHEMA ${q(schema)}`); schemaCreated=true;
      // Existing migrations own their BEGIN/COMMIT. Keep the schema on the session,
      // then use a separate atomic transaction for supplied rows and the reader role.
      await client.query(`SET search_path=${q(schema)},public`);
      for (const name of fs.readdirSync(path.join(root,'migrations')).filter(n=>n.endsWith('.sql')).sort()) {
        stage='migration_'+name.split('_')[0]; await client.query(fs.readFileSync(path.join(root,'migrations',name),'utf8'));
      }
      await client.query('BEGIN');
      for (const table of TABLES) {
        const rows=raw.tables[table] || []; if (!rows.length) continue;
        stage='insert_'+table;
        const allowed=(await client.query('SELECT column_name FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2',[schema,table])).rows.map(r=>r.column_name);
        const columns=Object.keys(rows[0]); assert.ok(columns.every(c=>allowed.includes(c)));
        const names=columns.map(q).join(',');
        await client.query(`INSERT INTO ${q(schema)}.${q(table)} (${names}) SELECT ${names} FROM jsonb_populate_recordset(NULL::${q(schema)}.${q(table)},$1::jsonb)`,[JSON.stringify(rows)]);
      }
      stage='reader_role'; const password=randomBytes(24).toString('hex');
      const statement=(await client.query("SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD %L',$1::text,$2::text) AS sql",[role,password])).rows[0].sql;
      await client.query(statement);
      await client.query(`GRANT USAGE ON SCHEMA ${q(schema)} TO ${q(role)}; GRANT SELECT ON ALL TABLES IN SCHEMA ${q(schema)} TO ${q(role)}`);
      await client.query('COMMIT'); committed=true;
      const connection=new URL(target); connection.username=role; connection.password=password;
      readerUrl=connection.toString();
      reader=new Pool({connectionString:connection.toString(),max:1,connectionTimeoutMillis:5000,
        options:`-c search_path=${schema} -c timezone=UTC -c default_transaction_read_only=on -c statement_timeout=10000`});
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
    async function inventory() {
      const client=await reader.connect();
      try {
        await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const identity=(await client.query("SELECT current_schema() AS schema,current_setting('transaction_read_only') AS readonly,current_setting('TimeZone') AS timezone")).rows[0];
        assert.deepEqual(identity,{schema,readonly:'on',timezone:'UTC'});
        const tables=(await client.query('SELECT tablename FROM pg_tables WHERE schemaname=$1 ORDER BY tablename',[schema])).rows.map(r=>r.tablename);
        assert.equal(tables.length,16);
        const rows=[];
        for (const table of tables) {
          const row=(await client.query(`SELECT count(*)::int AS count,COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb)::text AS data FROM ${q(schema)}.${q(table)} t`)).rows[0];
          rows.push({table,count:row.count,sha256:sha256(row.data)}); counts[table]=row.count;
        }
        return rows;
      } finally { await client.query('ROLLBACK'); client.release(); }
    }
    stage='inventory_before'; const before=await inventory();
    const appModule=require('../backend/index'); productPool=appModule.pool;
    const {createTokenService}=require('../backend/services/token.service');
    const tokens=createTokenService({accessSecret:process.env.JWT_ACCESS_SECRET,refreshSecret:process.env.JWT_REFRESH_SECRET});
    server=appModule.createApp({db:reader,tokenService:tokens,advancedAnalytics:{enabled:true,clock:()=>new Date(raw.asOf)}}).listen(0,'127.0.0.1');
    await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
    const users=new Map((raw.tables.users || []).map(u=>[u.id,u]));
    stage='http_collection'; for (const req of raw.requests) {
      const actor=req.actorId===null?null:users.get(req.actorId);
      const response=await fetch(`http://127.0.0.1:${server.address().port}`+requestPath(req),{
        headers:actor?{authorization:'Bearer '+tokens.issueTokenPair(actor).accessToken}:{},redirect:'error',signal:AbortSignal.timeout(20000)});
      const body=await response.json(); assertSafeDto(body);
      actual.data.api[req.id]={status:response.status,body};
    }
    stage='inventory_after'; const after=await inventory(); assert.deepEqual(after,before);
    const accessFd=reservePrivate(path.join(outputDirectory,'access.private.json'));
    fs.writeFileSync(accessFd,JSON.stringify({version:1,kind:'SPRINT7_READ_ONLY_VIEW',databaseUrl:readerUrl,schema,
      asOf:raw.asOf,rawInputSha256:input.rawInputSha256,productSha,technical,runtimeManifestSha256:runtime.sha256,
      inventory:after,actors:(raw.tables.users||[]).map(({id,role,email})=>({id,role,email}))},null,2)+'\n');
    fs.closeSync(accessFd);
    actual.data.db={counts,inventoryUnchanged:true};
    const apiExpected=technical?null:{...expected,cases:expected.cases.filter(c=>c.channel!=='ui')};
    assert.ok(technical || apiExpected.cases.length, 'API_OR_DB_EXPECTED_REQUIRED');
    const comparison=technical?{version:1,status:'TECHNICAL_FIXTURE_COLLECTED',sprint7Acceptance:'PENDING',counts:{pass:0,fail:0}}:compareExpected(apiExpected,actual);
    Object.assign(comparison,{technical,checkoutSha:productSha,rawInputSha256:input.rawInputSha256,
      sourceExpectedSha256:expectedSource?.sha256 ?? null,
      pendingUiCases:input.pendingUiCases,independenceRequiresPeerReview:true,runtimeSource:runtime,
      trackedDirty:!!execFileSync('git',['-c','core.fsmonitor=false','status','--porcelain','--untracked-files=no'],{cwd:root,encoding:'utf8'}).trim(),
      fixedClock:'createApp dependency injection only; no public clock query',
      requestCount:raw.requests.length,inventory:after,database:decodeURIComponent(target.pathname.slice(1)),schema,readerRole:role,
      schemaPolicy:'New schema/reader role preserved for review; no existing schema reset',
      sources:Object.fromEntries(['scripts/sprint7-official-qa.cjs','scripts/lib/sprint7-official-input.cjs'].map(p=>[p,sha256(fs.readFileSync(path.join(root,p)))]))});
    fs.writeFileSync(actualFd,JSON.stringify(actual,null,2)+'\n');
    fs.writeFileSync(reportFd,JSON.stringify(comparison,null,2)+'\n');
    console.log(JSON.stringify({status:comparison.status,counts:comparison.counts,pendingUiCases:input.pendingUiCases.length,sprint7Acceptance:'PENDING'}));
    process.exitCode=comparison.counts.fail?1:0;
  } catch (error) {
    fs.writeFileSync(reportFd,JSON.stringify({version:1,status:'FAIL',sprint7Acceptance:'PENDING',
      counts:{pass:0,fail:1},failure:'OFFICIAL_COLLECTION_FAILED (private input and payloads omitted)',
      stage,errorCode:/^[A-Z0-9_]{1,40}$/.test(error.code||'')?error.code:'ASSERTION_OR_COLLECTION_ERROR',
      checkoutSha:productSha,rawInputSha256:input.rawInputSha256,
      ...(schemaCreated?{preservedSchema:schema}:{}),
      ...(committed?{preservedReaderRole:role}:{fixtureTransaction:'ROLLED_BACK'})},null,2)+'\n');
    process.exitCode=1;
  } finally {
    if (server?.listening) await new Promise(resolve=>server.close(resolve));
    if (reader) await reader.end(); if (productPool) await productPool.end(); await owner.end();
    fs.closeSync(actualFd); fs.closeSync(reportFd);
    if (committed) console.log('NEW_TEST_SCHEMA_PRESERVED; no existing fixture reset');
  }
}
if (require.main===module) main().catch(()=>{console.error('OFFICIAL_QA_FAILED (private input and payloads omitted)');process.exitCode=1;});
