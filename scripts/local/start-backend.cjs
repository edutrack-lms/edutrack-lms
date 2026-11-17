'use strict';
const { secret, databaseUrl } = require('./database.cjs');
try {
  // Explicit Compose-only connection; never falls back to a host .env/Neon URL.
  process.env.DATABASE_URL = databaseUrl('edutrack_local_runtime', secret('runtime_password'));
  process.env.DATABASE_TRANSPORT = 'tcp';
  process.env.JWT_ACCESS_SECRET = secret('jwt_access');
  process.env.JWT_REFRESH_SECRET = secret('jwt_refresh');
  const { createApp, pool } = require('../../backend/index.js');
  const { createTokenService } = require('../../backend/services/token.service.js');
  const tokenService = createTokenService({ accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET });
  const server = createApp({ tokenService }).listen(3000, '0.0.0.0', () => console.log('LOCAL_BACKEND_READY'));
  const stop = () => server.close(async () => { await pool.end(); });
  process.once('SIGINT', stop); process.once('SIGTERM', stop);
} catch {
  console.error('LOCAL_BACKEND_START_FAILED (private values omitted)');
  process.exitCode = 1;
}
