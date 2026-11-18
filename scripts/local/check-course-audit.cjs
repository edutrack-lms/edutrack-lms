'use strict';
const assert=require('node:assert/strict');
const {Pool}=require('../../backend/node_modules/pg');
const {DATABASE,secret,databaseUrl}=require('./database.cjs');
async function main(){
  const [course,actor,...extra]=process.argv.slice(2),uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  assert.ok(!extra.length && uuid.test(course||'') && uuid.test(actor||''));
  // Operational inspector only, through initialize's owner secret; Backend keeps INSERT-only audit access.
  const db=new Pool({connectionString:databaseUrl('postgres',secret('database_password')),max:1,
    options:'-c timezone=UTC -c default_transaction_read_only=on -c statement_timeout=10000'});
  try{
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const who=(await db.query("SELECT current_database() AS database,current_user AS role,current_setting('transaction_read_only') AS readonly")).rows[0];
    assert.deepEqual(who,{database:DATABASE,role:'postgres',readonly:'on'});
    const rows=(await db.query('SELECT action,actor_id::text AS actor,resource_type AS resource FROM audit_logs WHERE resource_id=$1 ORDER BY action',[course])).rows;
    assert.deepEqual(rows,['course.deleted','course.published','course.unpublished'].map(action=>({action,actor,resource:'course'})));
    assert.equal((await db.query('SELECT count(*)::int AS n FROM courses WHERE id=$1',[course])).rows[0].n,0);
    console.log(JSON.stringify({status:'PASS',events:3,actorMatches:true,deniedAndNoopAddedNoEvent:true,deletedResourceAbsent:true,transaction:'READ ONLY'}));
  }finally{await db.query('ROLLBACK');await db.end();}
}
main().catch(()=>{console.error('LOCAL_AUDIT_CHECK_FAILED (private values omitted)');process.exitCode=1;});
