'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const lib = require('../../../scripts/lib/sprint7-load-evidence.cjs');
const { buildDataset } = require('./dataset.cjs');
const dataset = buildDataset({ seed: 'evidence-unit', asOf: '2026-11-01T00:00:00Z' });
const fixture = { seed: dataset.seed, asOf: dataset.asOf, fingerprint: dataset.fingerprint, schema: 's7_tu_evidence', databaseUrl: 'postgresql://unit:DO_NOT_PRINT@127.0.0.1:5547/edutrack_evidence_test' };
const cfg = { purpose: 'plumbing', runId: 'unit-only', application: { poolMax: 5, advancedAnalyticsEnabled: true, databaseTransport: 'tcp' } };
const context = () => lib.validateConfig(cfg, fixture);
function temp(t) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's7-evidence-unit-')); fs.chmodSync(dir, 0o700); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; }
function write(file, value, mode = 0o600) { fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value), { mode }); }
const state = { database: 'edutrack_evidence_test', schema: 's7_tu_evidence', read_only: 'on', timezone: 'UTC', schema_exists: true };
function mockDb({ settings = state, rows = dataset.tables, invariant = 0 } = {}) {
    const queries = [];
    return { queries, async query(sql, values) {
            queries.push({ sql, values });
            if (sql.startsWith('BEGIN') || sql === 'ROLLBACK')
                return { rows: [] };
            if (sql.startsWith('SELECT current_database'))
                return { rows: [settings] };
            if (sql.startsWith('SELECT tablename FROM'))
                return { rows: lib.TABLES.map(tablename => ({ tablename })) };
            if (sql.startsWith('SELECT to_jsonb')) {
                const name = sql.match(/\."([a-z_]+)" t/)[1];
                return { rows: (rows[name] || []).map(data => ({ data })) };
            }
            if (sql.startsWith('SELECT tablename,indexname'))
                return { rows: [{ tablename: 'users', indexname: 'users_pkey', indexdef: 'CREATE UNIQUE INDEX users_pkey ON s7_tu_evidence.users USING btree (id)' }] };
            if (sql.startsWith('SELECT count(*)::int'))
                return { rows: [{ n: invariant }] };
            throw new Error('Unexpected SQL in unit fixture');
        } };
}
test('private paths reject checkout files, symlinks, broad modes and overwrite before opening DB', t => {
    const dir = temp(t), repo = path.join(dir, 'repo');
    fs.mkdirSync(repo, { mode: 0o700 });
    const input = path.join(dir, 'input.json');
    write(input, { safe: true });
    assert.deepEqual(lib.readPrivate(input, repo), { safe: true });
    const repoFile = path.join(repo, 'input.json');
    write(repoFile, {});
    assert.throws(() => lib.readPrivate(repoFile, repo), /OUTSIDE_REPO/);
    fs.symlinkSync(repo, path.join(dir, 'alias'));
    assert.throws(() => lib.reservePrivate(path.join(dir, 'alias', 'out.json'), repo), /OUTSIDE_REPO/);
    const link = path.join(dir, 'link.json');
    fs.symlinkSync(input, link);
    assert.throws(() => lib.readPrivate(link, repo));
    fs.chmodSync(input, 0o644);
    assert.throws(() => lib.readPrivate(input, repo), /0600/);
    fs.chmodSync(input, 0o600);
    const out = path.join(dir, 'out.json'), fd = lib.reservePrivate(out, repo);
    fs.writeSync(fd, 'original');
    fs.closeSync(fd);
    assert.equal(fs.statSync(out).mode & 0o777, 0o600);
    assert.throws(() => lib.reservePrivate(out, repo));
    assert.equal(fs.readFileSync(out, 'utf8'), 'original');
    fs.chmodSync(dir, 0o755);
    assert.throws(() => lib.readPrivate(input, repo), /0700/);
});
test('remote URI/query overrides, unsafe schema, false fingerprint and unbounded monitor are rejected', () => {
    for (const databaseUrl of ['postgresql://unit:secret@example.com/qa_test', 'postgresql://unit:secret@127.0.0.1/qa_test?host=remote', 'postgresql://unit:secret@127.0.0.1/production', 'postgresql://unit:secret@127.0.0.1/qa_test#override'])
        assert.throws(() => lib.validateConfig({ ...cfg, databaseUrl }, fixture));
    assert.throws(() => lib.validateConfig(cfg, { ...fixture, schema: 'public' }));
    assert.throws(() => lib.validateConfig(cfg, { ...fixture, fingerprint: 'claimed-clean' }), /FINGERPRINT/);
    assert.throws(() => lib.validateConfig({ ...cfg, durationSeconds: 31 }, fixture), /PLUMBING_MAX/);
    assert.throws(() => lib.validateConfig({ ...cfg, purpose: 'run', pair: 1, vus: 100, durationSeconds: 601 }, fixture), /BOUNDED/);
    assert.throws(() => lib.validateConfig({ ...cfg, application: { ...cfg.application, password: 'forbidden' } }, fixture), /APP_CONFIG/);
    assert.throws(() => lib.validateConfig({ ...cfg, participants: { db: { kind: 'docker', container: 'production-postgres' } } }, fixture), /TEST_CONTAINER/);
});
test('CLI rejects remote secret-bearing config without producing output or revealing private values', t => {
    const dir = temp(t), f = path.join(dir, 'fixture.json'), c = path.join(dir, 'config.json'), out = path.join(dir, 'out.json');
    write(f, fixture);
    write(c, { ...cfg, fixtureFile: f, databaseUrl: 'postgresql://unit:NEVER_ECHO_THIS@remote.example/qa_test' });
    const r = spawnSync(process.execPath, [path.resolve(__dirname, '../../../scripts/sprint7-load-evidence.cjs'), 'snapshot', c, out, 'before'], { encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.equal(fs.existsSync(out), false);
    assert.doesNotMatch(r.stdout + r.stderr, /NEVER_ECHO_THIS|remote\.example|postgresql:\/\//);
});
test('READ ONLY view rejects database/schema fallback/timezone/writable mismatch before inventory, always rolls back', async () => {
    for (const edit of [{ database: 'another_test' }, { schema: 'public' }, { schema_exists: false }, { read_only: 'off' }, { timezone: 'Asia/Ho_Chi_Minh' }]) {
        const db = mockDb({ settings: { ...state, ...edit } });
        let called = false;
        await assert.rejects(lib.readView(db, context(), async () => { called = true; }), /READ_ONLY_SCHEMA_DATABASE_MISMATCH/);
        assert.equal(called, false);
        assert.equal(db.queries[0].sql, 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        assert.equal(db.queries.at(-1).sql, 'ROLLBACK');
    }
    const db = mockDb();
    await assert.rejects(lib.readView(db, context(), () => { throw new Error('action failed'); }), /action failed/);
    assert.equal(db.queries.at(-1).sql, 'ROLLBACK');
});
test('snapshot proves seed equivalence through actual rows, catches smoke/admin changes and hashes full inventory', async () => {
    const db = mockDb();
    const clean = await lib.captureSnapshot(db, context(), 'before');
    assert.equal(clean.seededFieldsMatch, true);
    assert.equal(clean.baselineClean, null);
    assert.equal(clean.inventory.length, 16);
    assert.equal(clean.indexes[0].indexdef.includes('s7_tu_evidence.'), false);
    assert.ok(db.queries.every(({ sql }) => sql.startsWith('SELECT') || sql.startsWith('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY') || sql === 'ROLLBACK'));
    assert.ok(db.queries.filter(({ sql }) => sql.startsWith('SELECT to_jsonb')).every(({ sql }) => sql.includes('"s7_tu_evidence".') && sql.includes("- 'password_hash'")));
    const changed = { ...dataset.tables, users: [...dataset.tables.users, { id: 'extra-admin', role: 'admin' }], watch_sessions: dataset.tables.watch_sessions.map((r, i) => i ? r : { ...r, session_watch_seconds: 12345 }) };
    const dirty = await lib.captureSnapshot(mockDb({ rows: changed }), context(), 'plumbing');
    assert.equal(dirty.baselineClean, false);
    assert.equal(dirty.baselineStatus, 'NOT_CLEAN_OR_NOT_SEED_EQUIVALENT');
    assert.notEqual(dirty.inventorySha256, clean.inventorySha256);
    assert.equal(dirty.seedComparison.find(x => x.table === 'watch_sessions').matches, false);
    assert.equal(dirty.seedComparison.find(x => x.table === 'users').matches, false);
});
test('same row counts or claimed fingerprint do not conceal changed content; failed invariant cannot pass', async () => {
    const expected = [{ id: '1', updated_at: '2026-11-01T00:00:00.000Z', percent: 10 }];
    assert.equal(lib.compareSeedRows([{ id: '1', updated_at: '2026-11-01T00:00:00', percent: 10 }], expected).matches, true);
    assert.equal(lib.compareSeedRows([{ id: '1', updated_at: '2026-11-01T00:00:00', percent: 11 }], expected).matches, false);
    assert.equal(lib.compareSeedRows([{ id: '1', updated_at: '2026-11-01T00:00:00.000001', percent: 10 }], expected).matches, false);
    const bad = await lib.captureSnapshot(mockDb({ invariant: 1 }), context(), 'after');
    assert.equal(bad.baselineClean, false);
});
test('actual k6 Point VU values must be private and fresh; request secrets are never copied', t => {
    const dir = temp(t), file = path.join(dir, 'k6.json'), now = Date.parse('2026-11-12T12:00:00Z');
    const line = (time, value) => JSON.stringify({ type: 'Point', metric: 'vus', data: { time, value, tags: { token: 'DO_NOT_COPY' } } });
    write(file, 'partial line\n' + line('2026-11-12T11:59:59Z', 100) + '\n');
    assert.deepEqual(lib.readK6Vus(file, now), { status: 'OBSERVED', value: 100, time: '2026-11-12T11:59:59Z', ageMs: 1000 });
    assert.doesNotMatch(JSON.stringify(lib.readK6Vus(file, now)), /DO_NOT_COPY/);
    assert.equal(lib.readK6Vus(file, now + 10000).status, 'STALE_OR_FUTURE');
    write(file, line('2026-11-12T12:00:01Z', 100));
    assert.equal(lib.readK6Vus(file, now).status, 'STALE_OR_FUTURE');
    fs.chmodSync(file, 0o644);
    assert.equal(lib.readK6Vus(file, now).status, 'UNAVAILABLE');
    assert.equal(lib.readK6Vus(undefined, now).status, 'UNAVAILABLE');
});
test('bounded monitoring cannot manufacture missing SUT/DB/VU coverage or promote plumbing to full-load PASS', async () => {
    let clock = 0;
    const ctx = context();
    ctx.durationSeconds = 2;
    const result = await lib.collectMonitoring({}, ctx, { now: () => clock, sleep: async (ms) => { clock += ms; }, hostSample: () => ({ cpuTicks: [1], memoryTotalBytes: 10 }),
        participantSample: () => ({ status: 'UNAVAILABLE', reason: 'ROLE_NOT_CONFIGURED' }), pgSample: async () => ({ status: 'OBSERVED' }), readK6Vus: () => ({ status: 'UNAVAILABLE' }) });
    assert.equal(result.samples.length, 3);
    assert.equal(clock, 2000);
    assert.equal(result.fullLoadResult, false);
    assert.equal(result.status, 'CAPTURED_REVIEW_REQUIRED');
    assert.deepEqual(result.omissions, ['DB_NOT_OBSERVED', 'FRESH_VUS_NOT_OBSERVED', 'GENERATOR_NOT_OBSERVED', 'SUT_NOT_OBSERVED', 'SUT_POOL_QUEUE_NOT_OBSERVED']);
    assert.equal('monitoringValid' in result, false);
    assert.equal('fixtureResetVerified' in result, false);
});
test('pool sampler accepts last complete private JSONL point and rejects stale/broad/invalid counts without copying extras', t => {
    const dir=temp(t),file=path.join(dir,'pool.jsonl'),now=Date.parse('2026-11-12T12:00:00Z');
    write(file,JSON.stringify({capturedAt:'2026-11-12T11:59:59Z',totalCount:5,idleCount:2,waitingCount:3,privateSecret:'DO_NOT_COPY'})+'\n{"partial":');
    const actual=lib.readPoolSample(file,now);
    assert.equal(actual.status,'OBSERVED');
    assert.equal(actual.waitingCount,3);
    assert.doesNotMatch(JSON.stringify(actual),/DO_NOT_COPY|privateSecret/);
    assert.equal(lib.readPoolSample(file,now+10000).status,'STALE_OR_FUTURE');
    write(file,{capturedAt:'2026-11-12T11:59:59Z',totalCount:1,idleCount:2,waitingCount:0});
    assert.equal(lib.readPoolSample(file,now).status,'UNAVAILABLE');
    fs.chmodSync(file,0o644);
    assert.equal(lib.readPoolSample(file,now).status,'UNAVAILABLE');
});
test('full inventory preserves PostgreSQL microseconds including non-seeded columns without claiming a clean baseline', async () => {
    const ctx=context();ctx.dataset={...ctx.dataset,tables:{users:[{id:'unit-user'}]}};
    const a=await lib.captureSnapshot(mockDb({rows:{users:[{id:'unit-user',updated_at:'2026-11-12T12:00:00.000001'}]}}),ctx,'before');
    const b=await lib.captureSnapshot(mockDb({rows:{users:[{id:'unit-user',updated_at:'2026-11-12T12:00:00.000002'}]}}),ctx,'after');
    assert.equal(a.seededFieldsMatch,true);
    assert.equal(b.seededFieldsMatch,true);
    assert.equal(a.baselineClean,null);
    assert.notEqual(a.inventorySha256,b.inventorySha256);
});
test('monitoring flags Docker restart or replacement under the same configured name', async () => {
    let clock=0;const ctx=context();ctx.durationSeconds=1;ctx.participants={generator:{kind:'docker',container:'edutrack-s7-unit'}};
    const result=await lib.collectMonitoring({},ctx,{now:()=>clock,sleep:async ms=>{clock+=ms;},hostSample:()=>({}),pgSample:async()=>({status:'OBSERVED'}),
        participantSample:spec=>spec?{status:'OBSERVED',kind:'docker',containerId:'a'.repeat(64),startedAt:new Date(clock).toISOString()}:{status:'UNAVAILABLE'},
        readK6Vus:()=>({status:'UNAVAILABLE'}),readPoolSample:()=>({status:'UNAVAILABLE'})});
    assert.ok(result.omissions.includes('GENERATOR_CONTAINER_RESTARTED_OR_REPLACED'));
    assert.equal(result.fullLoadResult,false);
});
