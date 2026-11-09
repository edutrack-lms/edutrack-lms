// Verifies data in a manual pg_dump/pg_restore drill; never performs restore.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const restoreDatabase='edutrack_s7_restore_test';
const fail=code=>{const error=new Error(code);error.code=code;throw error;};
async function verifyLocalRestore(cfg,{Pool}={}) {
  const sourceUrl=new URL(cfg.databaseUrl);
  // Query overrides can redirect node-postgres to a different host/options.
  if (!['postgres:','postgresql:'].includes(sourceUrl.protocol) || sourceUrl.search ||
      !['localhost','127.0.0.1','[::1]'].includes(sourceUrl.hostname) ||
      !/^s7_tu_[a-z0-9_]{1,25}$/.test(cfg.schema||'')) fail('LOCAL_TEST_ONLY');
  const sourceDatabase=decodeURIComponent(sourceUrl.pathname.slice(1));
  if (!/(test|qa)/i.test(sourceDatabase)) fail('LOCAL_TEST_ONLY');
  // Target uses the same server/port. Decode first so URL escaping cannot
  // disguise the same database as a distinct source.
  if (sourceDatabase===restoreDatabase) fail('SAME_DATABASE');
  const targetUrl=new URL(sourceUrl);targetUrl.pathname='/'+restoreDatabase;
  if (!Pool) ({Pool}=require(path.join(process.env.S7_BACKEND_DIR||path.join(root,'backend'),'node_modules/pg')));
  const q=s=>'"'+s.replaceAll('"','""')+'"';
  async function inventory(url,expectedDatabase) {
    const pool=new Pool({connectionString:url,options:`-c search_path=${cfg.schema},public -c timezone=UTC`,max:1});
    let client;
    try {
      client=await pool.connect();await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const identity=(await client.query(`SELECT current_database() AS database,current_schema() AS schema,
        to_regnamespace($1)::oid AS schema_oid,current_setting('transaction_read_only') AS read_only`,[cfg.schema])).rows[0];
      if (identity.database!==expectedDatabase) fail('DATABASE_MISMATCH');
      if (identity.schema!==cfg.schema || identity.schema_oid==null) fail('SCHEMA_MISMATCH');
      if (identity.read_only!=='on') fail('READ_ONLY_REQUIRED');
      const names=(await client.query('SELECT tablename FROM pg_tables WHERE schemaname=$1 ORDER BY tablename',[cfg.schema])).rows;
      const result=[];
      for (const {tablename} of names) {
        // Qualification also prevents a later search_path fallback/shadowing.
        const rows=(await client.query(`SELECT to_jsonb(t)::text AS data FROM ${q(cfg.schema)}.${q(tablename)} t ORDER BY to_jsonb(t)::text`)).rows;
        result.push({table:tablename,count:rows.length,sha256:createHash('sha256').update(JSON.stringify(rows)).digest('hex')});
      }
      return {database:identity.database,schema:identity.schema,tables:result};
    } finally {
      try {if(client) await client.query('ROLLBACK');}
      finally {if(client) client.release();await pool.end();}
    }
  }
  const source=await inventory(sourceUrl.toString(),sourceDatabase);
  const restored=await inventory(targetUrl.toString(),restoreDatabase);
  if (source.database===restored.database) fail('SAME_DATABASE');
  if (!source.tables.length || JSON.stringify(source.tables)!==JSON.stringify(restored.tables)) fail('RESTORE_DATA_MISMATCH');
  return {status:'LOCAL_SCHEMA_DATA_RESTORE_MATCH',schema:cfg.schema,tables:source.tables,
    sourceDatabase:source.database,targetDatabase:restored.database,differentDatabasesVerified:true,schemaVerifiedOnBothConnections:true,
    tool:'pg_dump/pg_restore 14.24 custom format; --no-owner --no-acl',includesRolesOrGrants:false,
    sharedEnvironmentTested:false,scope:'Manual local schema-data drill only; not full issue #50 acceptance or proof of Neon recovery.'};
}
async function main() {
  const file=fs.realpathSync(process.argv[2]);
  if (file.startsWith(root+path.sep) || fs.statSync(file).mode&0o077) throw new Error('PRIVATE_CONFIG_REQUIRED');
  const cfg=JSON.parse(fs.readFileSync(file,'utf8'));
  console.log(JSON.stringify(await verifyLocalRestore(cfg),null,2));
}
if(require.main===module) main().catch(error=>{
  const allowed=['SAME_DATABASE','DATABASE_MISMATCH','SCHEMA_MISMATCH','READ_ONLY_REQUIRED','LOCAL_TEST_ONLY','RESTORE_DATA_MISMATCH'];
  console.error(JSON.stringify({status:'LOCAL_RESTORE_VERIFICATION_FAILED',code:allowed.includes(error.code)?error.code:'CHECK_FAILED',privateDetailsPrinted:false}));process.exitCode=1;
});
module.exports={verifyLocalRestore};
