// Only creates a new, isolated schema and temporary roles on a loopback test DB.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { buildDataset } = require('./dataset.cjs');
const root = path.resolve(__dirname, '../../..');
const q = value => '"' + value.replaceAll('"', '""') + '"';
async function main() {
  const [file, output] = process.argv.slice(2);
  if (!file || !output || !path.isAbsolute(file) || !path.isAbsolute(output)) throw new Error('PRIVATE_ABSOLUTE_PATHS_REQUIRED');
  const input = fs.realpathSync(file), parent = fs.realpathSync(path.dirname(output));
  for (const p of [input, parent]) if (p === root || p.startsWith(root + path.sep)) throw new Error('PRIVATE_PATH_OUTSIDE_REPO_REQUIRED');
  if (fs.statSync(input).mode & 0o077) throw new Error('PRIVATE_FILE_MODE_0600_REQUIRED');
  const cfg = JSON.parse(fs.readFileSync(input, 'utf8')), url = new URL(cfg.databaseUrl);
  if (!['postgres:','postgresql:'].includes(url.protocol) || !['127.0.0.1','localhost','[::1]'].includes(url.hostname) || !/(test|qa)/i.test(url.pathname) ||
      !/^s7_tu_[a-z0-9_]{1,25}$/.test(cfg.schema || '') || typeof cfg.password !== 'string' || Buffer.byteLength(cfg.password) < 16 || Buffer.byteLength(cfg.password) > 72) throw new Error('ISOLATED_TEST_CONFIG_REQUIRED');
  const dataset = buildDataset(cfg);
  const backend = process.env.S7_BACKEND_DIR || path.join(root, 'backend');
  const { Pool } = require(path.join(backend, 'node_modules/pg'));
  const bcrypt = require(path.join(backend, 'node_modules/bcrypt'));
  // Reserve the private output before opening any database pools.
  const privateFd = fs.openSync(output, 'wx', 0o600), roles = [];
  const control = new Pool({ connectionString: cfg.databaseUrl });
  const db = new Pool({ connectionString: cfg.databaseUrl, options: `-c search_path=${cfg.schema},public -c timezone=UTC` });
  let created = false, client, stage = 'create_schema';
  try {
    await control.query(`CREATE SCHEMA ${q(cfg.schema)}`); created = true;
    client = await db.connect();
    for (const name of fs.readdirSync(path.join(root, 'migrations')).filter(n => n.endsWith('.sql')).sort()) {
      stage = name; await client.query(fs.readFileSync(path.join(root, 'migrations', name), 'utf8'));
    }
    const hash = cfg.passwordHash || await bcrypt.hash(cfg.password, 12);
    if (bcrypt.getRounds(hash) < 12 || !await bcrypt.compare(cfg.password, hash)) throw new Error('PASSWORD_HASH_MISMATCH');
    await client.query('BEGIN');
    for (const [table, raw] of Object.entries(dataset.tables)) {
      stage = `insert_${table}`;
      if (!raw.length) continue;
      const rows = table === 'users' ? raw.map(r => ({ ...r, password_hash: hash })) : raw;
      const columns = Object.keys(rows[0]).map(q).join(',');
      await client.query(`INSERT INTO ${q(table)} (${columns}) SELECT ${columns} FROM jsonb_populate_recordset(NULL::${q(table)},$1::jsonb)`, [JSON.stringify(rows)]);
    }
    await client.query('COMMIT');
    stage = 'create_roles'; const connections = {};
    for (const kind of ['runtime','operator']) {
      const role = cfg.schema + '_' + kind, password = randomBytes(24).toString('hex');
      const statement = (await control.query("SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L',$1::text,$2::text) AS sql", [role,password])).rows[0].sql;
      await control.query(statement); roles.push(role);
      const target = new URL(cfg.databaseUrl); target.username = role; target.password = password; connections[kind] = target.toString();
    }
    stage = 'apply_grants'; const business = Object.keys(dataset.tables).filter(t => t !== 'watch_sessions');
    await client.query(`GRANT USAGE ON SCHEMA ${q(cfg.schema)} TO ${q(roles[0])}; GRANT SELECT,INSERT,UPDATE,DELETE ON ${business.map(q).join(',')} TO ${q(roles[0])}`);
    const grants = fs.readFileSync(path.join(root,'scripts/sql/grant-sprint6-access.sql'),'utf8').split('\n').filter(l => !l.startsWith('\\')).join('\n')
      .replaceAll(':"target_schema"',q(cfg.schema)).replaceAll(':"runtime_role"',q(roles[0])).replaceAll(':"snapshot_role"',q(roles[1]));
    await client.query(grants);
    stage = 'analyze';
    for (const table of Object.keys(dataset.tables)) await client.query(`ANALYZE ${q(table)}`);
    stage = 'verify_counts'; const actualCounts = {};
    for (const table of Object.keys(dataset.tables)) actualCounts[table] = (await client.query(`SELECT count(*)::int AS n FROM ${q(table)}`)).rows[0].n;
    if (JSON.stringify(actualCounts) !== JSON.stringify(dataset.counts)) throw new Error('FIXTURE_COUNT_MISMATCH');
    const sourceSha = execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
    fs.writeFileSync(privateFd, JSON.stringify({ ...cfg, passwordHash: hash, sourceSha, fingerprint: dataset.fingerprint, connections,
      pgOptions: `-c search_path=${cfg.schema},public -c timezone=UTC`, accounts: dataset.accounts.map(a => ({...a,password:cfg.password})) },null,2)+'\n');
    console.log(JSON.stringify({status:'CREATED_LOCAL_FIXTURE',sourceSha,schema:cfg.schema,seed:cfg.seed,asOf:dataset.asOf,fingerprint:dataset.fingerprint,counts:actualCounts,roles,synthetic:true,credentialsPrinted:false}));
  } catch (error) {
    console.error(JSON.stringify({stage, code: /^[A-Z0-9_]{1,40}$/.test(error.code || '') ? error.code : 'SETUP_FAILED'}));
    if (client) await client.query('ROLLBACK');
    if (created) await control.query(`DROP SCHEMA ${q(cfg.schema)} CASCADE`);
    for (const role of roles.reverse()) await control.query(`DROP ROLE ${q(role)}`);
    fs.unlinkSync(output); throw error;
  } finally { fs.closeSync(privateFd); if (client) client.release(); await db.end(); await control.end(); }
}
main().catch(() => { console.error('Local fixture setup failed; inspect private config/isolated schema. No credentials printed.'); process.exitCode=1; });
