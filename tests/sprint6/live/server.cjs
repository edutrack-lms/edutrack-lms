// Integration harness only: real #139 API + #142 migration/technical fixture.
// Never import this into the application or read the inherited DATABASE_URL.
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { randomBytes } = require('node:crypto');
const { Pool } = require('pg');

async function main() {
  const connectionString = process.env.S6_TEST_DATABASE_URL;
  const url = new URL(connectionString || 'invalid:');
  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
      url.search ||
      !/^\/an_sprint6_test$/.test(url.pathname)) {
    throw new Error('Use an explicit loopback an_sprint6_test DB; shared/Neon DBs are refused.');
  }
  const backend = process.env.S6_BACKEND_PATH;
  if (!backend || !process.env.S6_SESSION_FILE) throw new Error('Set S6_BACKEND_PATH and S6_SESSION_FILE.');
  // Override before importing backend config/load-env, including its unused default pool.
  process.env.DATABASE_URL = connectionString;
  process.env.DATABASE_TRANSPORT = 'tcp';
  const requireBackend = createRequire(path.join(backend, 'index.js'));
  const express = requireBackend('express');
  const { createApp, pool: defaultPool } = requireBackend('./index.js');
  const { createTokenService } = requireBackend('./services/token.service.js');
  const { createTechnicalFixture } = requireBackend('./scripts/lib/sprint6-db-fixture.js');
  const schema = `an_s6_ui_${process.pid}`;
  const db = new Pool({ connectionString, options: `-c search_path=${schema},public` });
  await db.query(`CREATE SCHEMA ${schema}`);
  const client = await db.connect();
  try {
    const migrations = path.resolve(backend, '../migrations');
    for (const name of fs.readdirSync(migrations).filter(n => /^\d+.*\.sql$/.test(n)).sort()) {
      await client.query(fs.readFileSync(path.join(migrations, name), 'utf8'));
    }
  } finally { client.release(); }
  const fixture = await createTechnicalFixture(db, { tag: 'AN_UI_S6' });
  const tokenService = createTokenService({
    accessSecret: randomBytes(32).toString('hex'), refreshSecret: randomBytes(32).toString('hex'),
  });
  const owner = fixture.safeReport.accounts.find(a => a.role === 'instructor');
  const session = {
    token: tokenService.issueTokenPair(owner).accessToken,
    cases: fixture.safeReport.cases,
    schema,
  };
  fs.writeFileSync(process.env.S6_SESSION_FILE, JSON.stringify(session), { mode: 0o600 });
  // Serve the real production UI and API on one origin. Build with VITE_API_URL=/api/v1.
  const app = createApp({ db, tokenService });
  const dist = path.resolve(__dirname, '../../..', 'frontend/dist');
  // createApp's final 404 handler precedes static routes, so wrap it for SPA serving.
  const serverApp = express();
  // Preserve the /api prefix expected by the real router.
  serverApp.use((req, res, next) => {
    if (req.path.startsWith('/api/')) return app(req, res, next);
    next();
  });
  serverApp.get('/health', (_req, res) => res.json({ status: 'OK' }));
  serverApp.use(express.static(dist));
  serverApp.get('/{*path}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  const server = serverApp.listen(5196, '127.0.0.1', () => console.log('Sprint 6 local API/UI ready (isolated PostgreSQL schema).'));
  const stop = () => {
    fs.rmSync(process.env.S6_SESSION_FILE, { force: true });
    server.close(async () => { await db.end(); await defaultPool.end(); });
  };
  process.once('SIGINT', stop); process.once('SIGTERM', stop);
}
main().catch(error => { console.error('Local integration setup failed:', error.code || error.name); process.exit(1); });
