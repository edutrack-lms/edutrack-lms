'use strict';

// Optional test-only preload. It records timings, never arguments, SQL, credentials or tokens.
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

function installObserver({ sourceRoot, output, intervalMs = 250 }) {
  if (!path.isAbsolute(sourceRoot || '') || !path.isAbsolute(output || '')) throw Error('PROFILE_ABSOLUTE_PATH');
  const { privatePath } = require(path.join(sourceRoot, 'tests/sprint8/nfr01/source.cjs'));
  const destination = privatePath(output);
  const fd = fs.openSync(destination, 'wx', 0o600);
  const bcrypt = require(path.join(sourceRoot, 'backend/node_modules/bcrypt'));
  const { Pool } = require(path.join(sourceRoot, 'backend/node_modules/pg'));
  const tokens = require(path.join(sourceRoot, 'backend/services/token.service.js'));
  const original = { compare: bcrypt.compare, query: Pool.prototype.query, factory: tokens.createTokenService };
  const calls = { bcrypt: [], database: [], jwt: [] };
  let active = 0, peak = 0, closed = false;
  function threads() {
    if (process.platform !== 'linux') return null;
    const result = [];
    for (const tid of fs.readdirSync('/proc/self/task')) {
      try {
        const prefix = '/proc/self/task/' + tid;
        const text = fs.readFileSync(prefix + '/stat', 'utf8');
        const fields = text.slice(text.lastIndexOf(')') + 2).trim().split(/\s+/);
        result.push({ tid: Number(tid), name: fs.readFileSync(prefix + '/comm', 'utf8').trim(),
          cpuTicks: Number(fields[11]) + Number(fields[12]) });
      } catch (error) { if (error.code !== 'ENOENT' && error.code !== 'ESRCH') throw error; }
    }
    return result;
  }
  const write = record => fs.writeSync(fd, JSON.stringify(record) + '\n');
  const sample = () => write({ kind: 'PROCESS', at: new Date().toISOString(), cpu: process.cpuUsage(),
    rssBytes: process.memoryUsage().rss, bcryptActive: active, threads: threads() });
  bcrypt.compare = function (...args) {
    // Product uses the Promise API. Leave the callback API unchanged.
    if (typeof args.at(-1) === 'function') return original.compare.apply(this, args);
    const started = performance.now(); active++; peak = Math.max(peak, active);
    let promise;
    try { promise = original.compare.apply(this, args); }
    catch (error) { active--; throw error; }
    return promise.then(value => {
      calls.bcrypt.push({ elapsedMs: performance.now() - started, success: value === true });
      return value;
    }, error => { calls.bcrypt.push({ elapsedMs: performance.now() - started, rejected: true }); throw error; })
      .finally(() => { active--; });
  };
  Pool.prototype.query = function (...args) {
    if (typeof args.at(-1) === 'function') return original.query.apply(this, args);
    const started = performance.now();
    const promise = original.query.apply(this, args);
    if (!promise || typeof promise.then !== 'function') return promise;
    return promise.then(value => { calls.database.push({ elapsedMs: performance.now() - started, ok: true }); return value; },
      error => { calls.database.push({ elapsedMs: performance.now() - started, ok: false }); throw error; });
  };
  tokens.createTokenService = function (...args) {
    const service = original.factory.apply(this, args), issue = service.issueTokenPair;
    service.issueTokenPair = function (...input) {
      const started = performance.now();
      try { return issue.apply(this, input); }
      finally { calls.jwt.push({ elapsedMs: performance.now() - started }); }
    };
    return service;
  };
  write({ kind: 'PROFILE_START', at: new Date().toISOString(), node: process.version,
    uvThreadpoolSize: process.env.UV_THREADPOOL_SIZE || 'DEFAULT_4',
    scope: 'DIAGNOSTIC_INSTRUMENTATION_NOT_PRODUCT_CHANGE_NOT_NFR_ACCEPTANCE' });
  sample();
  const timer = setInterval(sample, intervalMs); timer.unref();
  function close() {
    if (closed) return;
    closed = true; clearInterval(timer); sample();
    write({ kind: 'PROFILE_END', at: new Date().toISOString(), active, peak, calls });
    fs.closeSync(fd);
    bcrypt.compare = original.compare; Pool.prototype.query = original.query; tokens.createTokenService = original.factory;
    process.removeListener('SIGTERM', close); process.removeListener('SIGINT', close);
  }
  process.once('SIGTERM', close); process.once('SIGINT', close);
  return { close };
}

if (process.env.NFR01_PROFILE_OUTPUT) installObserver({ sourceRoot: process.env.NFR01_PROFILE_SOURCE_ROOT,
  output: process.env.NFR01_PROFILE_OUTPUT });
module.exports = { installObserver };
