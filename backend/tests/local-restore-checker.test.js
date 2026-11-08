const test=require('node:test'),assert=require('node:assert/strict');
const {verifyLocalRestore}=require('../../scripts/sprint7-verify-local-restore.cjs');
const base={databaseUrl:'postgresql://127.0.0.1:5432/edutrack_s7_source_test',schema:'s7_tu_checker'};
function fixture(overrides={}) {
  const calls=[];
  class Pool {
    constructor(config) {this.database=decodeURIComponent(new URL(config.connectionString).pathname.slice(1));calls.push({event:'pool',database:this.database});}
    async connect() {
      const database=this.database,custom=overrides[database]||{};
      return {release(){calls.push({event:'release',database});},query:async(sql,params)=>{
        calls.push({event:'query',database,sql,params});
        if(sql.startsWith('BEGIN')||sql==='ROLLBACK') return {rows:[]};
        if(sql.includes('current_database()')) return {rows:[{database,schema:base.schema,schema_oid:123,read_only:'on',...custom.identity}]};
        if(sql.includes('FROM pg_tables')) {assert.deepEqual(params,[base.schema]);return {rows:custom.empty?[]:[{tablename:'probe'}]};}
        assert.ok(sql.includes('FROM "s7_tu_checker"."probe"'),'table reads must be schema-qualified');
        return {rows:[{data:custom.data||'{"id":1}'}]};
      }};
    }
    async end() {calls.push({event:'end',database:this.database});}
  }
  return {Pool,calls};
}
test('different databases with the intended schema and identical nonempty data match',async()=>{
  const f=fixture(),r=await verifyLocalRestore(base,f);assert.equal(r.status,'LOCAL_SCHEMA_DATA_RESTORE_MATCH');
  assert.equal(r.differentDatabasesVerified,true);assert.equal(r.schemaVerifiedOnBothConnections,true);
  assert.equal(f.calls.filter(x=>x.event==='end').length,2);
});
for(const source of ['edutrack_s7_restore_test','edutrack_s7_restore_t%65st']) test('reject self-comparison before connecting: '+source,async()=>{
  const f=fixture();await assert.rejects(()=>verifyLocalRestore({...base,databaseUrl:'postgresql://127.0.0.1:5432/'+source},f),{code:'SAME_DATABASE'});
  assert.equal(f.calls.length,0);
});
test('query overrides cannot redirect the validated local connection',async()=>{
  const f=fixture();await assert.rejects(()=>verifyLocalRestore({...base,databaseUrl:base.databaseUrl+'?host=example.test'},f),{code:'LOCAL_TEST_ONLY'});assert.equal(f.calls.length,0);
});
for(const database of ['edutrack_s7_source_test','edutrack_s7_restore_test']) test('reject missing schema/fallback to public on '+database,async()=>{
  const f=fixture({[database]:{identity:{schema:'public',schema_oid:null}}});
  await assert.rejects(()=>verifyLocalRestore(base,f),{code:'SCHEMA_MISMATCH'});
  assert.ok(!f.calls.some(c=>c.database===database&&c.sql?.includes('FROM pg_tables')),'reject before inventory could read public');
});
test('an existing but inaccessible schema must not fall back to public',async()=>{
  const f=fixture({edutrack_s7_restore_test:{identity:{schema:'public',schema_oid:456}}});
  await assert.rejects(()=>verifyLocalRestore(base,f),{code:'SCHEMA_MISMATCH'});
});
test('verify the database reported by PostgreSQL as well as the URL',async()=>{
  const f=fixture({edutrack_s7_source_test:{identity:{database:'edutrack_s7_restore_test'}}});
  await assert.rejects(()=>verifyLocalRestore(base,f),{code:'DATABASE_MISMATCH'});
});
test('matching data does not excuse a writable transaction',async()=>{
  const f=fixture({edutrack_s7_restore_test:{identity:{read_only:'off'}}});await assert.rejects(()=>verifyLocalRestore(base,f),{code:'READ_ONLY_REQUIRED'});
});
test('different data remains a failure after identity/schema checks pass',async()=>{
  const f=fixture({edutrack_s7_restore_test:{data:'{"id":2}'}});await assert.rejects(()=>verifyLocalRestore(base,f),{code:'RESTORE_DATA_MISMATCH'});
});
test('empty schema inventories do not establish a successful restore',async()=>{
  const f=fixture({edutrack_s7_source_test:{empty:true},edutrack_s7_restore_test:{empty:true}});await assert.rejects(()=>verifyLocalRestore(base,f),{code:'RESTORE_DATA_MISMATCH'});
});
