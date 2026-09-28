const test = require('node:test');
const assert = require('node:assert/strict');
const { pool: appPool } = require('../index');
const { pool: configPool } = require('../config/db');

test('app uses the shared database pool from config/db', () => {
  assert.strictEqual(appPool, configPool);
});
