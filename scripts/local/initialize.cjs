'use strict';
const { Pool } = require('../../backend/node_modules/pg');
const { seedDemo } = require('../seed-sprint5-demo.js');
const { DATABASE, secret, databaseUrl } = require('./database.cjs');

async function main() {
  const origin = new URL(process.env.S7_LOCAL_ORIGIN);
  if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1' ||
      origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash)
    throw new Error('LOCAL_ORIGIN_INVALID');
  const pool = new Pool({ connectionString: databaseUrl('postgres', secret('database_password')), max: 1 });
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const identity = (await client.query('SELECT current_database() AS name')).rows[0];
      if (identity.name !== DATABASE) throw new Error('LOCAL_DATABASE_MISMATCH');
      // The official image applies the unmodified 001-006 only on an empty volume.
      const count = (await client.query("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public'")).rows[0].n;
      const columns = (await client.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='watch_sessions'")).rows;
      if (count !== 16 || !columns.some(c => c.column_name === 'session_watch_seconds'))
        throw new Error('LOCAL_MIGRATIONS_INCOMPLETE');
      await client.query('SELECT pg_advisory_xact_lock(165016, 7011)');
      for (const [role, key] of [['edutrack_local_runtime', 'runtime_password'], ['edutrack_local_snapshot', 'snapshot_password']]) {
        const password = secret(key);
        if (!(await client.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [role])).rowCount)
          await client.query(`CREATE ROLE ${role} LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT`);
        else await client.query(`ALTER ROLE ${role} LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT`);
      }
      await client.query(`REVOKE CREATE ON SCHEMA public FROM PUBLIC;
        GRANT CONNECT ON DATABASE ${DATABASE} TO edutrack_local_runtime, edutrack_local_snapshot;
        GRANT USAGE ON SCHEMA public TO edutrack_local_runtime, edutrack_local_snapshot;
        GRANT SELECT, INSERT, UPDATE ON users, enrollments, lesson_progress, watch_sessions TO edutrack_local_runtime;
        GRANT SELECT, INSERT, UPDATE, DELETE ON courses, modules, lessons, video_assets, quizzes, questions, options,
          submissions, answers, answer_options TO edutrack_local_runtime;
        GRANT INSERT ON audit_logs TO edutrack_local_runtime;
        GRANT SELECT ON courses, enrollments, modules, lessons, submissions, quizzes, questions, answers,
          lesson_progress, video_assets, watch_sessions TO edutrack_local_snapshot;
        GRANT SELECT, INSERT ON analytics_snapshots TO edutrack_local_snapshot;
        GRANT UPDATE(id) ON courses TO edutrack_local_snapshot;`);
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
    const seeded = await seedDemo(pool, { expectedDatabase: DATABASE,
      videoUrl: new URL('/fixtures/lesson-120s.mp4', origin).href, duration: 120,
      password: secret('demo_password') });
    const email = 's7.local.other-instructor@example.test';
    const existing = (await pool.query('SELECT role,status FROM users WHERE email=$1', [email])).rows[0];
    if (existing && (existing.role !== 'instructor' || existing.status !== 'active'))
      throw new Error('LOCAL_FIXTURE_IDENTITY_CONFLICT');
    if (!existing) {
      const { hashPassword } = require('../../backend/services/password.service.js');
      await pool.query("INSERT INTO users(name,email,password_hash,role) VALUES('Local instructor 2',$1,$2,'instructor')",
        [email, await hashPassword(secret('demo_password'))]);
    }
    console.log(JSON.stringify({ status: 'LOCAL_DATABASE_READY', seedAction: seeded.action,
      technicalFixture: 'Existing Sprint 5 demo; not official Sprint 7 expected', tables: 16,
      snapshotPolicy: 'Separate internal operator; UPDATE(id) is a real course-ID write capability' }));
  } finally { await pool.end(); }
}
main().catch(() => { console.error('LOCAL_INITIALIZATION_FAILED (private values omitted)'); process.exitCode = 1; });
