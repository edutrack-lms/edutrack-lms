// Existing S6 source only; this does not benchmark unimplemented S7 queries.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname,'..');
async function main() {
  const file = fs.realpathSync(process.argv[2]);
  if (file.startsWith(root+path.sep) || (fs.statSync(file).mode & 0o077)) throw new Error('PRIVATE_CONFIG_REQUIRED');
  const cfg = JSON.parse(fs.readFileSync(file,'utf8')), url = new URL(cfg.connections.runtime);
  if (!['localhost','127.0.0.1','[::1]'].includes(url.hostname) || !/(test|qa)/i.test(url.pathname) || !/^s7_tu_[a-z0-9_]{1,25}$/.test(cfg.schema)) throw new Error('ISOLATED_DB_REQUIRED');
  const {Pool} = require(path.join(process.env.S7_BACKEND_DIR || path.join(root,'backend'),'node_modules/pg'));
  const pool = new Pool({connectionString:cfg.connections.runtime,options:cfg.pgOptions,max:1});
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const settings = (await client.query("SELECT version(),current_schema() AS schema,current_setting('TimeZone') AS timezone,current_setting('transaction_read_only') AS read_only")).rows[0];
    if (settings.schema !== cfg.schema || settings.read_only !== 'on' || settings.timezone !== 'UTC') throw new Error('READ_VIEW_MISMATCH');
    let sql;
    const {readAnalyticsSource} = require(path.join(root,'backend/services/analytics-source.service'));
    await readAnalyticsSource({query:async text=>{sql=text;return {rows:[{total:0,completed:0,pairs:null,watch:null}]};}},cfg.accounts.find(a=>a.role==='instructor').courses[0].id);
    const ids = cfg.accounts.filter(a=>a.role==='instructor').filter((_,i)=>[0,49,99].includes(i)).map(a=>a.courses[0].id);
    const plans = [];
    for (const id of ids) plans.push({courseId:id,plan:(await client.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) '+sql,[id])).rows[0]['QUERY PLAN']});
    const indexes = (await client.query('SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname=current_schema() ORDER BY tablename,indexname')).rows;
    const types = (await client.query("SELECT table_name,column_name,data_type,numeric_precision,numeric_scale FROM information_schema.columns WHERE table_schema=current_schema() AND ((table_name IN ('lesson_progress','enrollments','watch_sessions') AND column_name IN ('updated_at','enrolled_at','started_at','tracking_started_at','session_watch_seconds')) OR (table_name='submissions' AND column_name='score')) ORDER BY table_name,column_name")).rows;
    await client.query('ROLLBACK');
    console.log(JSON.stringify({kind:'S6_SOURCE_ONLY_NOT_S7_PERFORMANCE',sourceSha:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
      fixtureFingerprint:cfg.fingerprint,settings,types,indexes,sql,plans},null,2));
  } finally {if(client) {await client.query('ROLLBACK');client.release();} await pool.end();}
}
main().catch(()=>{console.error('EXPLAIN failed; no connection details printed.');process.exitCode=1;});
