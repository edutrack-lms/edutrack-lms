const test = require('node:test');
const assert = require('node:assert/strict');
const { Pool: PostgresPool } = require('pg');
const { Pool: NeonPool, neonConfig } = require('@neondatabase/serverless');
const { createDatabasePool } = require('../config/create-pool');

const local = 'postgresql://test:dummy@127.0.0.1:5432/edutrack_test';
const neon = 'postgresql://test:dummy@ep-example.ap-southeast-1.aws.neon.tech/edutrack_integration?sslmode=require';

test('auto transport keeps local/CI on pg and supports PG* defaults', async () => {
  for (const env of [{ DATABASE_URL: local }, {}]) {
    const pool = createDatabasePool(env);
    assert.ok(pool instanceof PostgresPool);
    await pool.end();
  }
});

test('Neon auto transport uses session-capable secure WebSockets', async () => {
  const pool = createDatabasePool({ DATABASE_URL: neon });
  assert.ok(pool instanceof NeonPool);
  assert.equal(neonConfig.useSecureWebSocket, true);
  assert.equal(neonConfig.poolQueryViaFetch, false);
  await pool.end();
});

test('explicit TCP override supports Neon without changing local behavior', async () => {
  const pool = createDatabasePool({ DATABASE_URL: neon, DATABASE_TRANSPORT: 'tcp' });
  assert.ok(pool instanceof PostgresPool);
  await pool.end();
});

test('invalid config is rejected without echoing credentials', () => {
  assert.throws(() => createDatabasePool({ DATABASE_TRANSPORT: 'wrong' }), /DATABASE_TRANSPORT/);
  assert.throws(() => createDatabasePool({ DATABASE_URL: 'postgresql://secret-password@[' }),
    error => !error.message.includes('secret-password') && /DATABASE_URL/.test(error.message));
  assert.throws(() => createDatabasePool({ DATABASE_URL: local, DATABASE_TRANSPORT: 'neon-ws' }), /requires a Neon/);
  assert.throws(() => createDatabasePool({ DATABASE_TRANSPORT: 'neon-ws' }), /requires a Neon/);
});

test('idle connection errors are handled without logging the URL or query', async () => {
  const logs = [];
  const pool = createDatabasePool({ DATABASE_URL: local }, { error: entry => logs.push(entry) });
  pool.emit('error', new Error('postgresql://user:secret@host/db SELECT private_data'));
  assert.deepEqual(logs, [{ event: 'DATABASE_POOL_IDLE_ERROR' }]);
  await pool.end();
});
