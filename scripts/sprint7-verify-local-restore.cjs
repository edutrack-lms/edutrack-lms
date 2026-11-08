// Verifies data in a manual pg_dump/pg_restore drill; never performs restore.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
async function main() {
  const file=fs.realpathSync(process.argv[2]);
  if (file.startsWith(root+path.sep) || fs.statSync(file).mode&0o077) throw new Error('PRIVATE_CONFIG_REQUIRED');
  const cfg=JSON.parse(fs.readFileSync(file,'utf8')),target=new URL(cfg.databaseUrl);
  if (!['localhost','127.0.0.1','[::1]'].includes(target.hostname) || !/(test|qa)/i.test(target.pathname) || !/^s7_tu_[a-z0-9_]{1,25}$/.test(cfg.schema)) throw new Error('LOCAL_TEST_ONLY');
  const {Pool}=require(path.join(process.env.S7_BACKEND_DIR||path.join(root,'backend'),'node_modules/pg'));
  const q=s=>'"'+s.replaceAll('"','""')+'"';
  async function inventory(url) {
    const pool=new Pool({connectionString:url,options:`-c search_path=${cfg.schema},public -c timezone=UTC`,max:1});
    let client;
    try {
      client=await pool.connect();await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const names=(await client.query("SELECT tablename FROM pg_tables WHERE schemaname=current_schema() ORDER BY tablename")).rows;
      const result=[];
      for (const {tablename} of names) {
        const rows=(await client.query(`SELECT to_jsonb(t)::text AS data FROM ${q(tablename)} t ORDER BY to_jsonb(t)::text`)).rows;
        result.push({table:tablename,count:rows.length,sha256:createHash('sha256').update(JSON.stringify(rows)).digest('hex')});
      }
      await client.query('ROLLBACK');return result;
    } finally {if(client) client.release();await pool.end();}
  }
  const source=await inventory(target.toString());
  target.pathname='/edutrack_s7_restore_test';const restored=await inventory(target.toString());
  if (!source.length || JSON.stringify(source)!==JSON.stringify(restored)) throw new Error('RESTORE_DATA_MISMATCH');
  console.log(JSON.stringify({status:'LOCAL_SCHEMA_DATA_RESTORE_MATCH',schema:cfg.schema,tables:source,
    tool:'pg_dump/pg_restore 14.24 custom format; --no-owner --no-acl',includesRolesOrGrants:false,
    sharedEnvironmentTested:false,scope:'Manual local schema-data drill only; not full issue #50 acceptance or proof of Neon recovery.'},null,2));
}
main().catch(()=>{console.error('LOCAL_RESTORE_VERIFICATION_FAILED; no private rows or connection details printed.');process.exitCode=1;});
