'use strict';
const { Pool } = require('../../backend/node_modules/pg');
const { createHash } = require('node:crypto');
const { DATABASE, secret, databaseUrl } = require('./database.cjs');
async function main() {
  const pool = new Pool({ connectionString: databaseUrl('postgres', secret('database_password')), max: 1 });
  const c = await pool.connect();
  try {
    await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const identity = (await c.query('SELECT current_database() AS database, current_schema() AS schema, version() AS postgres')).rows[0];
    if (identity.database !== DATABASE || identity.schema !== 'public') throw new Error('LOCAL_DATABASE_MISMATCH');
    const names = (await c.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows;
    if (names.length !== 16) throw new Error('LOCAL_SCHEMA_INCOMPLETE');
    const inventory = [];
    for (const { tablename } of names) {
      const rows = (await c.query(`SELECT to_jsonb(t)::text AS value FROM "${tablename.replaceAll('"','""')}" t ORDER BY to_jsonb(t)::text`)).rows;
      inventory.push({ table: tablename, count: rows.length,
        sha256: createHash('sha256').update(JSON.stringify(rows)).digest('hex') });
    }
    const privileges = (await c.query(`SELECT
      has_table_privilege('edutrack_local_runtime','audit_logs','INSERT') AS runtime_audit_insert,
      has_table_privilege('edutrack_local_runtime','audit_logs','UPDATE') AS runtime_audit_update,
      has_table_privilege('edutrack_local_runtime','audit_logs','DELETE') AS runtime_audit_delete,
      has_table_privilege('edutrack_local_runtime','analytics_snapshots','INSERT') AS runtime_snapshot_insert,
      has_table_privilege('edutrack_local_snapshot','analytics_snapshots','INSERT') AS operator_snapshot_insert,
      has_table_privilege('edutrack_local_snapshot','analytics_snapshots','UPDATE') AS operator_snapshot_update,
      has_table_privilege('edutrack_local_snapshot','analytics_snapshots','DELETE') AS operator_snapshot_delete,
      has_column_privilege('edutrack_local_snapshot','courses','id','UPDATE') AS operator_update_id,
      has_column_privilege('edutrack_local_snapshot','courses','title','UPDATE') AS operator_update_title`)).rows[0];
    const expected = { runtime_audit_insert:true, runtime_audit_update:false, runtime_audit_delete:false,
      runtime_snapshot_insert:false, operator_snapshot_insert:true, operator_snapshot_update:false,
      operator_snapshot_delete:false, operator_update_id:true, operator_update_title:false };
    if (Object.entries(expected).some(([k,v]) => privileges[k] !== v)) throw new Error('LOCAL_PRIVILEGES_INVALID');
    const roles = (await c.query("SELECT rolname,rolsuper,rolcreatedb,rolcreaterole,rolinherit FROM pg_roles WHERE rolname IN ('edutrack_local_runtime','edutrack_local_snapshot') ORDER BY rolname")).rows;
    if (roles.length !== 2 || roles.some(r => r.rolsuper || r.rolcreatedb || r.rolcreaterole || r.rolinherit))
      throw new Error('LOCAL_ROLE_BOUNDARY_INVALID');
    const lessonId = require('../lib/sprint5-demo-data.js').id('lesson/video');
    const progress = (await c.query(`SELECT p.last_position AS "lastPosition",p.percent::float AS percent,p.completed
      FROM lesson_progress p JOIN users u ON u.id=p.student_id
      WHERE u.email='s5.demo.new@example.test' AND p.lesson_id=$1`,[lessonId])).rows[0] || null;
    const watch = (await c.query(`SELECT count(*)::int AS sessions,SUM(w.session_watch_seconds)::float AS "watchSeconds"
      FROM watch_sessions w JOIN users u ON u.id=w.student_id JOIN video_assets v ON v.id=w.video_id
      WHERE u.email='s5.demo.new@example.test' AND v.lesson_id=$1`,[lessonId])).rows[0];
    console.log(JSON.stringify({ status:'PASS', ...identity, tables:16, privileges, roles, inventory,
      technicalPlaybackObservation:{progress,...watch} }));
  } finally { await c.query('ROLLBACK'); c.release(); await pool.end(); }
}
main().catch(() => { console.error('LOCAL_DATABASE_CHECK_FAILED (private values omitted)'); process.exitCode = 1; });
