'use strict';
const fs = require('node:fs');
const DATABASE = 'edutrack_s7_local_test';
function secret(name) {
  const value = fs.readFileSync(`/run/secrets/${name}`, 'utf8').trim();
  if (!/^[a-f0-9]{48,64}$/.test(value)) throw new Error('LOCAL_SECRET_INVALID');
  return value;
}
function databaseUrl(role, password) {
  if (!['postgres', 'edutrack_local_runtime', 'edutrack_local_snapshot'].includes(role) ||
      !/^[a-f0-9]{48,64}$/.test(password)) throw new Error('LOCAL_DATABASE_CONFIG_INVALID');
  return `postgresql://${role}:${password}@database:5432/${DATABASE}`;
}
module.exports = { DATABASE, secret, databaseUrl };
