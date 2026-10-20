const { Pool: PostgresPool } = require('pg');

function createDatabasePool(env = process.env, logger = console) {
  const connectionString = env.DATABASE_URL || undefined;
  const transport = env.DATABASE_TRANSPORT || 'auto';
  if (!['auto', 'tcp', 'neon-ws'].includes(transport)) {
    throw new Error('DATABASE_TRANSPORT must be auto, tcp or neon-ws.');
  }

  let isNeon = false;
  if (connectionString) {
    let url;
    try {
      url = new URL(connectionString);
      if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error();
    } catch {
      // Do not include the URL/password in configuration errors.
      throw new Error('DATABASE_URL must be a valid PostgreSQL connection string.');
    }
    isNeon = url.hostname.endsWith('.neon.tech');
  }

  const useNeon = transport === 'neon-ws' || (transport === 'auto' && isNeon);
  if (useNeon && !isNeon) {
    throw new Error('neon-ws requires a Neon DATABASE_URL (*.neon.tech).');
  }

  let Pool = PostgresPool;
  if (useNeon) {
    const { Pool: NeonPool, neonConfig } = require('@neondatabase/serverless');
    neonConfig.webSocketConstructor = require('ws');
    neonConfig.useSecureWebSocket = true;
    // Keep queries and interactive transactions on the same transport.
    neonConfig.poolQueryViaFetch = false;
    Pool = NeonPool;
  }

  const pool = new Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 20000,
    idleTimeoutMillis: 10000,
  });
  // The driver removes an idle socket that closes while Neon sleeps or the
  // network reconnects. A later request obtains a fresh connection.
  pool.on('error', () => logger.error({ event: 'DATABASE_POOL_IDLE_ERROR' }));
  return pool;
}

module.exports = { createDatabasePool };
