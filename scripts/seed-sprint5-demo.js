'use strict';
/** Dedicated local/test seed. Never runs migrations, deletes rows or resets demo activity. */
const path = require('node:path');
const { createRequire } = require('node:module');
const { buildFixture } = require('./lib/sprint5-demo-data');
const backendRequire = createRequire(path.join(__dirname, '../backend/package.json'));
function fail(code, message) { const e = new Error(message); e.code = code; throw e; }
function configFromEnv(env) {
  if (env.NODE_ENV === 'production' || env.SEED_DEMO_CONFIRM !== 'local-test-only')
    fail('SEED_CONFIRM_REQUIRED', 'Set SEED_DEMO_CONFIRM=local-test-only on a local/test database.');
  if (!env.SEED_DATABASE_URL || !env.SEED_EXPECTED_DATABASE)
    fail('SEED_DATABASE_REQUIRED', 'Set SEED_DATABASE_URL and SEED_EXPECTED_DATABASE explicitly.');
  let url;
  try { url = new URL(env.SEED_DEMO_VIDEO_URL); } catch { fail('SEED_VIDEO_REQUIRED', 'Set a real HTTP(S) SEED_DEMO_VIDEO_URL.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.href.length > 500)
    fail('SEED_VIDEO_INVALID', 'Video URL must be HTTP(S), <=500 chars, with no embedded credentials.');
  const duration = Number(env.SEED_DEMO_VIDEO_DURATION);
  if (!Number.isInteger(duration) || duration < 1 || duration > 2147483647)
    fail('SEED_DURATION_INVALID', 'Set the actual positive integer video duration in seconds.');
  return { connectionString: env.SEED_DATABASE_URL, expectedDatabase: env.SEED_EXPECTED_DATABASE,
    videoUrl: url.href, duration, password: env.SEED_DEMO_PASSWORD };
}
async function preflight(c, fixture, expectedDatabase) {
  const database = (await c.query('SELECT current_database() AS name')).rows[0].name;
  if (database !== expectedDatabase) fail('SEED_WRONG_DATABASE', 'Connected database does not match SEED_EXPECTED_DATABASE.');
  // Parse all required columns without reading user rows. Also detects missing migration 005.
  const columns = new Map();
  for (const { table, row } of fixture.rows) {
    if (!columns.has(table)) columns.set(table, new Set());
    Object.keys(row).forEach(k => columns.get(table).add(k));
  }
  for (const [table, names] of columns) await c.query(`SELECT ${[...names].join(',')} FROM ${table} LIMIT 0`);
  const required = [
    ['video_assets', 'chk_video_assets_duration_positive'],
    ['lesson_progress', 'chk_lesson_progress_completed_requires_90'],
    ['questions', 'chk_question_type'], ['questions', 'chk_question_points'],
    ['quizzes', 'chk_quiz_attempts'], ['submissions', 'chk_submission_score'],
    ['submissions', 'chk_submission_attempt_no']
  ];
  for (const [table, name] of required) {
    const found = await c.query('SELECT 1 FROM pg_constraint WHERE conrelid=$1::regclass AND conname=$2 AND contype=\'c\' AND convalidated', [table, name]);
    if (!found.rowCount) fail('SEED_SCHEMA_INCOMPLETE', `Missing validated constraint: ${name}. Apply/review migrations through 005 first.`);
  }
  const unique = await c.query(`SELECT pg_get_expr(i.indpred,i.indrelid) AS predicate FROM pg_index i
    JOIN pg_class r ON r.oid=i.indexrelid WHERE i.indrelid='submissions'::regclass
    AND r.relname='uq_submission_in_progress' AND i.indisunique AND i.indisvalid`);
  if (!unique.rowCount || !unique.rows[0].predicate?.includes('in_progress'))
    fail('SEED_SCHEMA_INCOMPLETE', 'Missing valid unique active-attempt index from 005.');
}
function rowKey(item) { return item.row.id ? ['id'] : ['answer_id', 'option_id']; }
async function existingRow(c, item) {
  const keys = rowKey(item);
  return (await c.query(`SELECT * FROM ${item.table} WHERE ${keys.map((k, i) => `${k}=$${i + 1}`).join(' AND ')}`, keys.map(k => item.row[k]))).rows[0];
}
async function seedDemo(db, config, { verifyOnly = false } = {}) {
  const fixture = buildFixture(config.videoUrl, config.duration);
  const c = await db.connect();
  let began = false, releaseError;
  try {
    await c.query(verifyOnly ? 'BEGIN READ ONLY' : 'BEGIN'); began = true;
    await c.query("SET LOCAL lock_timeout='10s'");
    if (!verifyOnly) await c.query('SELECT pg_advisory_xact_lock(165016, 5001)');
    await preflight(c, fixture, config.expectedDatabase);
    let present = 0;
    for (const item of fixture.rows) {
      const old = await existingRow(c, item);
      if (!old) continue;
      present++;
      for (const key of item.identity) {
        const wanted = item.row[key];
        const actual = typeof wanted === 'number' ? Number(old[key]) : old[key];
        if (actual !== wanted) fail('SEED_DATA_CONFLICT', `Demo row changed: ${item.table}.${key}. No data was overwritten.`);
      }
    }
    if (present && present !== fixture.rows.length)
      fail('SEED_PARTIAL_DATA', 'Only part of this demo exists. Inspect with the DB owner; no automatic repair/reset.');
    if (!present && verifyOnly) fail('SEED_NOT_FOUND', 'Demo has not been seeded.');
    const created = present === 0;
    if (created) {
      const emails = fixture.accounts.map(a => a.email);
      if ((await c.query('SELECT 1 FROM users WHERE email=ANY($1::text[]) LIMIT 1', [emails])).rowCount)
        fail('SEED_EMAIL_CONFLICT', 'A demo email is already owned by another row. No accounts were changed.');
      if (typeof config.password !== 'string' || [...config.password].length < 12 || Buffer.byteLength(config.password, 'utf8') > 72)
        fail('SEED_PASSWORD_REQUIRED', 'New demo accounts require SEED_DEMO_PASSWORD: >=12 characters, <=72 UTF-8 bytes.');
      const { hashPassword } = require('../backend/services/password.service');
      const passwordHash = await hashPassword(config.password);
      for (const item of fixture.rows) {
        const row = { ...item.row, ...(item.table === 'users' ? { password_hash: passwordHash } : {}) };
        const keys = Object.keys(row);
        await c.query(`INSERT INTO ${item.table} (${keys.join(',')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(',')})`, keys.map(k => row[k]));
      }
    }
    await c.query('COMMIT'); began = false;
    return { action: verifyOnly ? 'verified' : created ? 'created' : 'already-present-preserved',
      database: config.expectedDatabase, courseId: fixture.courseId, quizId: fixture.quizId,
      videoLessonId: fixture.videoLessonId, editor: fixture.editor, baselineRows: fixture.rows.length,
      accounts: fixture.accounts.map(({ key, email, role }) => ({ scenario: key, email, role })),
      note: created ? 'Initial expectations: docs/SPRINT5_DEMO_SEED.md' : 'Existing activity and passwords preserved; initial metrics may have changed.' };
  } catch (e) {
    if (began) try { await c.query('ROLLBACK'); } catch (rollbackError) { releaseError = rollbackError; }
    throw e;
  } finally { c.release(releaseError); }
}
async function main() {
  const args = process.argv.slice(2);
  if (args.some(a => a !== '--verify') || args.length > 1) fail('SEED_ARGUMENT', 'Usage: node scripts/seed-sprint5-demo.js [--verify]');
  const config = configFromEnv(process.env);
  const { Pool } = backendRequire('pg');
  const pool = new Pool({ connectionString: config.connectionString, max: 2, connectionTimeoutMillis: 10000 });
  try { console.log(JSON.stringify(await seedDemo(pool, config, { verifyOnly: args.includes('--verify') }), null, 2)); }
  finally { await pool.end(); }
}
if (require.main === module) main().catch(e => {
  // Do not print connection URLs, SQL parameters, password hashes or raw DB errors.
  console.error(`[seed] ${/^SEED_/.test(e.code || '') ? e.code + ': ' + e.message : 'Database/connection error (' + (e.code || 'UNKNOWN') + '). No seed changes committed.'}`);
  process.exitCode = 1;
});
module.exports = { seedDemo, configFromEnv };
