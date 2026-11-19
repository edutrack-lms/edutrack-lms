'use strict';
// Evidence only: never starts/stops a workload, creates/resets a schema, or writes SQL.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { localTestUrl } = require('./local-test-url.cjs');
const { buildDataset } = require('../../tests/sprint7/load/dataset.cjs');
const ROOT = path.resolve(__dirname, '../..');
const TABLES = ['users', 'courses', 'modules', 'lessons', 'video_assets', 'quizzes', 'questions', 'options', 'enrollments',
    'submissions', 'answers', 'answer_options', 'lesson_progress', 'watch_sessions', 'analytics_snapshots', 'audit_logs'].sort();
const sha256 = value => createHash('sha256').update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest('hex');
const fail = code => { const error = new Error(code); error.code = code; throw error; };
const q = value => '"' + value.replaceAll('"', '""') + '"';
const inside = (file, root) => file === root || file.startsWith(root + path.sep);
function privateParent(file, root = ROOT) {
    if (typeof file !== 'string' || !path.isAbsolute(file))
        fail('PRIVATE_ABSOLUTE_PATH_REQUIRED');
    const parent = fs.realpathSync(path.dirname(file));
    if (inside(parent, fs.realpathSync(root)))
        fail('PRIVATE_PATH_OUTSIDE_REPO_REQUIRED');
    const stat = fs.statSync(parent);
    if ((stat.mode & 0o077) !== 0 || stat.uid !== process.getuid())
        fail('PRIVATE_DIRECTORY_MODE_0700_REQUIRED');
    return path.join(parent, path.basename(file));
}
function readPrivateBytes(file, root = ROOT, tailBytes = null) {
    const target = privateParent(file, root);
    const fd = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    try {
        const stat = fs.fstatSync(fd);
        if (!stat.isFile() || (stat.mode & 0o777) !== 0o600 || stat.uid !== process.getuid() || (!tailBytes && stat.size > 16 * 1024 * 1024))
            fail('PRIVATE_FILE_MODE_0600_REQUIRED');
        if (!tailBytes) {
            const bytes = fs.readFileSync(fd);
            if (bytes.length > 16 * 1024 * 1024)
                fail('PRIVATE_FILE_MODE_0600_REQUIRED');
            return bytes;
        }
        const size = Math.min(stat.size, tailBytes), buffer = Buffer.alloc(size);
        fs.readSync(fd, buffer, 0, size, stat.size - size);
        return buffer;
    }
    finally {
        fs.closeSync(fd);
    }
}
function readPrivateText(file, root = ROOT, tailBytes = null) {
    return readPrivateBytes(file, root, tailBytes).toString('utf8');
}
function readPrivateJsonSource(file, root = ROOT) {
    const bytes = readPrivateBytes(file, root);
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    return { value: JSON.parse(text), bytes, sha256: sha256(bytes) };
}
function readPrivate(file, root = ROOT) {
    return JSON.parse(readPrivateText(file, root));
}
function reservePrivate(file, root = ROOT) {
    return fs.openSync(privateParent(file, root), fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
}
function validateConfig(cfg, fixture) {
    if (!cfg || !['plumbing', 'run'].includes(cfg.purpose) || !/^[a-z0-9_-]{1,64}$/.test(cfg.runId || '') ||
        !/^s7_tu_[a-z0-9_]{1,25}$/.test(fixture.schema || ''))
        fail('ISOLATED_EVIDENCE_CONFIG_REQUIRED');
    const url = localTestUrl(cfg.databaseUrl || fixture.databaseUrl);
    const dataset = buildDataset(fixture);
    if (fixture.fingerprint !== dataset.fingerprint)
        fail('FIXTURE_DECLARED_FINGERPRINT_MISMATCH');
    const app = cfg.application;
    if (!app || !Number.isInteger(app.poolMax) || app.poolMax < 1 || app.poolMax > 1000 ||
        typeof app.advancedAnalyticsEnabled !== 'boolean' || app.databaseTransport !== 'tcp' ||
        Object.keys(app).some(key => !['poolMax', 'advancedAnalyticsEnabled', 'databaseTransport'].includes(key)))
        fail('DECLARED_APP_CONFIG_REQUIRED');
    if (cfg.purpose === 'run' && (![1, 2, 3].includes(cfg.pair) || ![100, 1000].includes(cfg.vus)))
        fail('PAIR_VUS_REQUIRED');
    const participants = cfg.participants || {};
    if (Object.keys(participants).some(key => !['generator', 'sut', 'db'].includes(key)))
        fail('PARTICIPANT_ROLE_INVALID');
    for (const spec of Object.values(participants)) {
        if (!spec || !['pid', 'docker'].includes(spec.kind))
            fail('PARTICIPANT_INVALID');
        if (spec.kind === 'pid' && (!Number.isInteger(spec.pid) || spec.pid < 2))
            fail('PARTICIPANT_PID_INVALID');
        if (spec.kind === 'docker' && !/^edutrack-[a-z0-9-]*(?:s7|test|qa)[a-z0-9-]*$/.test(spec.container || ''))
            fail('TEST_CONTAINER_REQUIRED');
    }
    const durationSeconds = cfg.durationSeconds ?? 3, intervalMs = cfg.intervalMs ?? 1000;
    if (!Number.isInteger(durationSeconds) || durationSeconds < 1 || durationSeconds > 600 ||
        !Number.isInteger(intervalMs) || intervalMs < 1000 || intervalMs > 10000)
        fail('BOUNDED_MONITOR_REQUIRED');
    if (cfg.purpose === 'plumbing' && durationSeconds > 30)
        fail('PLUMBING_MAX_30_SECONDS');
    if (cfg.workloadFile && !/^tests\/sprint7\/load\/[a-z0-9_-]+\.js$/.test(cfg.workloadFile))
        fail('WORKLOAD_SOURCE_PATH_INVALID');
    return { cfg, fixture, dataset, url: url.toString(), database: decodeURIComponent(url.pathname.slice(1)),
        schema: fixture.schema, participants, durationSeconds, intervalMs };
}
function sourceMetadata(cfg = {}) {
    const git = args => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 5000 });
    const tracked = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', 'backend', 'migrations', 'tests/sprint7/load/workload.js'])
        .split('\0').filter(Boolean);
    const workloadFile = cfg.workloadFile || 'tests/sprint7/load/workload.js';
    const files = [...new Set([...tracked, workloadFile, 'scripts/sprint7-load-evidence.cjs', 'scripts/lib/sprint7-load-evidence.cjs',
            'scripts/lib/local-test-url.cjs', ...['dataset.cjs', 'seed-local.cjs', 'check-core.cjs', 'workload.js', 'compare.cjs'].map(name => 'tests/sprint7/load/' + name)])].sort();
    const manifest = files.map(file => {
        const absolute = path.join(ROOT, file);
        if (fs.lstatSync(absolute).isSymbolicLink() || !inside(fs.realpathSync(absolute), ROOT))
            fail('SOURCE_SYMLINK_NOT_ALLOWED');
        return { file, sha256: sha256(fs.readFileSync(absolute)) };
    });
    return { head: git(['rev-parse', 'HEAD']).trim(), manifestSha256: sha256(manifest), files: manifest,
        dirty: git(['status', '--porcelain', '--untracked-files=normal', '--', ...files]).trim().length > 0,
        workloadSha256: sha256(fs.readFileSync(path.join(ROOT, 'tests/sprint7/load/workload.js'))),
        declaredExecutedWorkload: { file: workloadFile, sha256: sha256(fs.readFileSync(path.join(ROOT, workloadFile))) },
        collectorSha256: sha256(fs.readFileSync(__filename)), nodeCollectorVersion: process.version,
        limitation: 'Filesystem bytes and Git HEAD, not proof of the already-running SUT process or node_modules; app settings are declared separately.' };
}
async function readView(client, context, action) {
    let started = false;
    try {
        await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        started = true;
        const state = (await client.query("SELECT current_database() AS database,current_schema() AS schema,current_setting('server_version') AS pg_version,current_setting('transaction_read_only') AS read_only,current_setting('TimeZone') AS timezone,EXISTS(SELECT 1 FROM pg_namespace WHERE nspname=$1) AS schema_exists", [context.schema])).rows[0];
        if (!state || state.database !== context.database || state.schema !== context.schema || state.schema_exists !== true || state.read_only !== 'on' || state.timezone !== 'UTC')
            fail('READ_ONLY_SCHEMA_DATABASE_MISMATCH');
        return await action(client, state);
    }
    finally {
        if (started)
            await client.query('ROLLBACK');
    }
}
function normalized(value, timestamps = false) {
    if (Array.isArray(value))
        return value.map(v => normalized(v, timestamps));
    if (value && typeof value === 'object')
        return Object.fromEntries(Object.keys(value).sort().map(key => [key, normalized(value[key], timestamps)]));
    // UTC is asserted on the connection. Pad, never round/truncate PG microseconds.
    if (timestamps && typeof value === 'string') {
        const m = value.match(/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,6}))?(?:Z|\+00:00)?$/);
        if (m)
            return m[1] + '.' + (m[2] || '').padEnd(6, '0') + 'Z';
    }
    return value;
}
const rowHash = (rows, timestamps = false) => sha256(rows.map(row => JSON.stringify(normalized(row, timestamps))).sort());
function compareSeedRows(actual, expected) {
    const columns = Object.keys(expected[0] || {});
    const projected = actual.map(row => Object.fromEntries(columns.map(key => [key, row[key]])));
    return { expectedCount: expected.length, actualCount: actual.length,
        expectedSha256: rowHash(expected, true), actualSha256: rowHash(projected, true),
        matches: actual.length === expected.length && rowHash(projected, true) === rowHash(expected, true) };
}
async function captureSnapshot(client, context, phase) {
    if (!['before', 'after', 'plumbing'].includes(phase))
        fail('SNAPSHOT_PHASE_REQUIRED');
    return readView(client, context, async (db, identity) => {
        const tables = (await db.query('SELECT tablename FROM pg_tables WHERE schemaname=$1 ORDER BY tablename', [context.schema])).rows.map(row => row.tablename);
        if (JSON.stringify(tables) !== JSON.stringify(TABLES))
            fail('FIXTURE_TABLE_SET_MISMATCH');
        const inventory = [], seedComparison = [];
        for (const table of tables) {
            const rows = (await db.query(`SELECT to_jsonb(t) - 'password_hash' AS data FROM ${q(context.schema)}.${q(table)} t LIMIT 100001`)).rows.map(row => row.data);
            if (rows.length > 100000)
                fail('INVENTORY_SIZE_LIMIT');
            inventory.push({ table, count: rows.length, sha256: rowHash(rows) });
            seedComparison.push({ table, ...compareSeedRows(rows, context.dataset.tables[table] || []) });
        }
        const indexes = (await db.query('SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname=$1 ORDER BY tablename,indexname', [context.schema])).rows
            .map(row => ({ ...row, indexdef: row.indexdef.replaceAll(q(context.schema) + '.', '<schema>.').replaceAll(context.schema + '.', '<schema>.') }));
        const invariants = {};
        const checks = {
            progress_out_of_bounds: `SELECT count(*)::int AS n FROM ${q(context.schema)}.lesson_progress WHERE percent<0 OR percent>100 OR (completed AND percent<90)`,
            watch_out_of_bounds: `SELECT count(*)::int AS n FROM ${q(context.schema)}.watch_sessions w JOIN ${q(context.schema)}.video_assets v ON v.id=w.video_id WHERE w.max_position<0 OR w.max_position>v.duration OR w.session_watch_seconds<0`,
            watch_outside_enrollment: `SELECT count(*)::int AS n FROM ${q(context.schema)}.watch_sessions w JOIN ${q(context.schema)}.video_assets v ON v.id=w.video_id JOIN ${q(context.schema)}.lessons l ON l.id=v.lesson_id JOIN ${q(context.schema)}.modules m ON m.id=l.module_id WHERE NOT EXISTS(SELECT 1 FROM ${q(context.schema)}.enrollments e WHERE e.student_id=w.student_id AND e.course_id=m.course_id)`
        };
        for (const [name, sql] of Object.entries(checks))
            invariants[name] = (await db.query(sql)).rows[0].n;
        const seededFieldsMatch = seedComparison.every(row => row.matches) && Object.values(invariants).every(n => n === 0);
        return { kind: 'READ_ONLY_FIXTURE_SNAPSHOT', phase, capturedAt: new Date().toISOString(),
            databaseIdentity: identity,
            datasetFingerprint: context.dataset.fingerprint, seed: context.dataset.seed, asOf: context.dataset.asOf,
            seededFieldsMatch, baselineClean: seededFieldsMatch ? null : false,
            baselineStatus: seededFieldsMatch ? 'SEEDED_FIELDS_MATCH_REQUIRES_BASELINE_REVIEW' : 'NOT_CLEAN_OR_NOT_SEED_EQUIVALENT',
            inventory, inventorySha256: sha256(inventory), seedComparison, indexes, indexSha256: sha256(indexes), invariants,
            limitations: ['Seed comparison checks deterministic seeded columns; full inventory additionally hashes other columns except password_hash.',
                'A matching seed subset does not establish clean default/non-seeded fields. baselineClean stays null until external baseline/reset evidence is reviewed; never promoted to true by this collector.',
                'A before snapshot is necessary but does not prove an external reset occurred or prohibit concurrent writers.',
                'After snapshots may differ because the workload writes progress/watch; review invariant failures separately.'] };
    });
}
function numericFile(file) {
    try {
        const value = fs.readFileSync(file, 'utf8').trim();
        return value === 'max' ? 'max' : /^\d+$/.test(value) ? Number(value) : null;
    }
    catch {
        return null;
    }
}
function cgroupSnapshot(directory) {
    const read = name => {
        try {
            return fs.readFileSync(path.join(directory, name), 'utf8').trim();
        }
        catch {
            return null;
        }
    };
    const stat = read('cpu.stat');
    return { memoryCurrentBytes: numericFile(path.join(directory, 'memory.current')), memoryMaxBytes: numericFile(path.join(directory, 'memory.max')),
        cpuMax: read('cpu.max')?.match(/^(?:max|\d+) \d+$/)?.[0] || null,
        cpuStat: stat ? Object.fromEntries(stat.split('\n').filter(line => /^[a-z_]+ \d+$/.test(line)).map(line => { const [key, v] = line.split(' '); return [key, Number(v)]; })) : null };
}
function hostSample() {
    const mem = fs.readFileSync('/proc/meminfo', 'utf8'), cpu = fs.readFileSync('/proc/stat', 'utf8').split('\n')[0];
    const kb = name => Number(mem.match(new RegExp('^' + name + ':\\s+(\\d+)', 'm'))?.[1] || 0) * 1024;
    return { cpuTicks: cpu.trim().split(/\s+/).slice(1).map(Number), memoryTotalBytes: kb('MemTotal'), memoryAvailableBytes: kb('MemAvailable'),
        cgroup: cgroupSnapshot('/sys/fs/cgroup'), cpus: os.cpus().length,
        limitation: 'Host and collector cgroup only; role samples below determine generator/SUT/DB coverage.' };
}
function pidSample(pid) {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8'), fields = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/);
    const mem = fs.readFileSync(`/proc/${pid}/status`, 'utf8');
    const group = fs.readFileSync(`/proc/${pid}/cgroup`, 'utf8').split('\n').find(line => line.startsWith('0::/'))?.slice(3);
    const safeGroup = group && !group.split('/').includes('..') ? path.join('/sys/fs/cgroup', group) : null;
    return { kind: 'pid', pid, startTimeTicks: Number(fields[19]), cpuUserTicks: Number(fields[11]), cpuSystemTicks: Number(fields[12]),
        rssBytes: Number(mem.match(/^VmRSS:\s+(\d+)/m)?.[1] || 0) * 1024,
        cgroup: safeGroup ? cgroupSnapshot(safeGroup) : null,
        limitation: 'One process, not all descendants/container/remote resources; CPU ticks are cumulative USER_HZ counters.' };
}
function bytesFromUnit(value) {
    const m = String(value).trim().match(/^([\d.]+)\s*(B|kB|KB|MB|GB|TB|KiB|MiB|GiB|TiB)$/);
    if (!m)
        fail('DOCKER_STATS_FORMAT_INVALID');
    return Number(m[1]) * ({ B: 1, kB: 1e3, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, TiB: 1024 ** 4 }[m[2]]);
}
function dockerSample(container) {
    const dockerEnv = { ...process.env };
    for (const key of ['DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH'])
        delete dockerEnv[key];
    const run = args => execFileSync('docker', ['--host=unix:///var/run/docker.sock', ...args], { env: dockerEnv, encoding: 'utf8', timeout: 4000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const raw = JSON.parse(run(['stats', '--no-stream', '--format', '{{json .}}', container]));
    const parts = String(raw.MemUsage).split('/');
    if (parts.length !== 2 || !/^[\d.]+%$/.test(raw.CPUPerc))
        fail('DOCKER_STATS_FORMAT_INVALID');
    const inspect = JSON.parse(run(['inspect', '--format', '{"id":{{json .Id}},"startedAt":{{json .State.StartedAt}},"running":{{json .State.Running}},"image":{{json .Image}},"limits":{{json .HostConfig}}}', container]));
    const limits = inspect.limits, image = inspect.image;
    if (!/^sha256:[a-f0-9]{64}$/.test(image) || !/^([a-f0-9]{64})$/.test(inspect.id) || !Number.isFinite(Date.parse(inspect.startedAt)) || inspect.running !== true)
        fail('DOCKER_IDENTITY_INVALID');
    if (!/^[a-f0-9]{12,64}$/.test(raw.ID || '') || !inspect.id.startsWith(raw.ID))
        fail('DOCKER_STATS_IDENTITY_MISMATCH');
    return { kind: 'docker', cpuPercent: Number(raw.CPUPerc.slice(0, -1)), memoryUsageBytes: bytesFromUnit(parts[0]), memoryLimitBytes: bytesFromUnit(parts[1]),
        pids: Number(raw.PIDs), containerId: inspect.id, startedAt: inspect.startedAt, imageId: image, limits: { memoryBytes: limits.Memory, nanoCpus: limits.NanoCpus, cpuQuota: limits.CpuQuota, cpuPeriod: limits.CpuPeriod, cpusetCpus: limits.CpusetCpus },
        limitation: 'Docker one-shot sample; CPU percent is Docker multicore convention, not host-normalized.' };
}
function participantSample(spec) {
    if (!spec)
        return { status: 'UNAVAILABLE', reason: 'ROLE_NOT_CONFIGURED' };
    try {
        return { status: 'OBSERVED', ...(spec.kind === 'pid' ? pidSample(spec.pid) : dockerSample(spec.container)) };
    }
    catch {
        return { status: 'UNAVAILABLE', reason: 'ROLE_SAMPLE_FAILED' };
    }
}
function readK6Vus(file, now = Date.now(), maxAgeMs = 5000) {
    if (!file)
        return { status: 'UNAVAILABLE', reason: 'K6_JSON_NOT_CONFIGURED' };
    let fd;
    try {
        const target = privateParent(file);
        fd = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
        const stat = fs.fstatSync(fd);
        if (!stat.isFile() || (stat.mode & 0o777) !== 0o600 || stat.uid !== process.getuid())
            fail('PRIVATE_K6_JSON_REQUIRED');
        const size = Math.min(stat.size, 1024 * 1024), buf = Buffer.alloc(size);
        fs.readSync(fd, buf, 0, size, stat.size - size);
        let best;
        for (const line of buf.toString('utf8').split('\n')) {
            let x;
            try {
                x = JSON.parse(line);
            }
            catch {
                continue;
            }
            if (x.type === 'Point' && x.metric === 'vus' && Number.isFinite(x.data?.value) && x.data.value >= 0 &&
                /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(x.data.time || '') && Number.isFinite(Date.parse(x.data.time))) {
                if (!best || Date.parse(x.data.time) > Date.parse(best.time))
                    best = { value: x.data.value, time: x.data.time };
            }
        }
        if (!best)
            return { status: 'UNAVAILABLE', reason: 'VU_POINT_NOT_IN_LAST_1MIB' };
        const ageMs = now - Date.parse(best.time);
        return { status: ageMs >= 0 && ageMs <= maxAgeMs ? 'OBSERVED' : 'STALE_OR_FUTURE', ...best, ageMs };
    }
    catch {
        return { status: 'UNAVAILABLE', reason: 'PRIVATE_K6_JSON_UNREADABLE' };
    }
    finally {
        if (fd !== undefined)
            fs.closeSync(fd);
    }
}
async function pgSample(client, context) {
    return readView(client, context, async (db, identity) => {
        const stats = (await db.query('SELECT numbackends,xact_commit,xact_rollback,blks_read,blks_hit,tup_returned,tup_fetched,tup_inserted,tup_updated,tup_deleted,conflicts,deadlocks,temp_files,temp_bytes FROM pg_stat_database WHERE datname=current_database()')).rows[0];
        const activity = (await db.query("SELECT count(*)::int AS connections,count(*) FILTER(WHERE state='active')::int AS active,count(*) FILTER(WHERE wait_event_type IS NOT NULL)::int AS waiting FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid()")).rows[0];
        return { status: 'OBSERVED', databaseIdentity: identity, stats, activity, limitation: 'Database-wide cumulative counters include collector transactions and any other schemas/users. Waiting is server-side wait, not node-pg pool queue time.' };
    });
}
function readPoolSample(file, now = Date.now(), maxAgeMs = 5000) {
    if (!file)
        return { status: 'UNAVAILABLE', reason: 'SUT_POOL_SAMPLE_NOT_CONFIGURED' };
    try {
        const text = readPrivateText(file, ROOT, 65536);
        let raw;
        try {
            raw = JSON.parse(text);
        }
        catch {
            for (const line of text.split('\n').reverse()) {
                try {
                    const candidate = JSON.parse(line);
                    if (candidate && typeof candidate === 'object' && candidate.capturedAt) {
                        raw = candidate;
                        break;
                    }
                }
                catch { }
            }
        }
        if (!raw || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(raw.capturedAt || ''))
            fail('SUT_POOL_SAMPLE_INVALID');
        const ageMs = now - Date.parse(raw.capturedAt);
        const counts = { totalCount: raw.totalCount, idleCount: raw.idleCount, waitingCount: raw.waitingCount };
        if (!Number.isFinite(ageMs) || Object.values(counts).some(n => !Number.isInteger(n) || n < 0) || counts.idleCount > counts.totalCount)
            fail('SUT_POOL_SAMPLE_INVALID');
        return { status: ageMs >= 0 && ageMs <= maxAgeMs ? 'OBSERVED' : 'STALE_OR_FUTURE', capturedAt: raw.capturedAt, ageMs, ...counts,
            limitation: 'Caller-provided in-process node-pg pool counters; queue depth is not queue wait latency. Verify sampler/SUT PID/source linkage separately.' };
    }
    catch {
        return { status: 'UNAVAILABLE', reason: 'PRIVATE_SUT_POOL_SAMPLE_UNREADABLE' };
    }
}
async function collectMonitoring(client, context, dependencies = {}) {
    const now = dependencies.now || Date.now, sleep = dependencies.sleep || (ms => new Promise(resolve => setTimeout(resolve, ms)));
    const sampleHost = dependencies.hostSample || hostSample, sampleParticipant = dependencies.participantSample || participantSample;
    const samplePg = dependencies.pgSample || pgSample, sampleVus = dependencies.readK6Vus || readK6Vus;
    const samplePool = dependencies.readPoolSample || readPoolSample;
    const startedAt = now(), samples = [], omissions = new Set(), identities = {};
    do {
        const startedSample = now(), roles = {};
        for (const role of ['generator', 'sut', 'db']) {
            roles[role] = sampleParticipant(context.participants[role]);
            if (roles[role].status !== 'OBSERVED')
                omissions.add(role.toUpperCase() + '_NOT_OBSERVED');
            if (roles[role].kind === 'pid' && roles[role].status === 'OBSERVED') {
                const id = 'pid:' + roles[role].pid + ':' + roles[role].startTimeTicks;
                if (identities[role] !== undefined && identities[role] !== id)
                    omissions.add(role.toUpperCase() + '_PID_REUSED');
                identities[role] = id;
            }
            if (roles[role].kind === 'docker' && roles[role].status === 'OBSERVED') {
                const id = 'docker:' + roles[role].containerId + ':' + roles[role].startedAt;
                if (identities[role] !== undefined && identities[role] !== id)
                    omissions.add(role.toUpperCase() + '_CONTAINER_RESTARTED_OR_REPLACED');
                identities[role] = id;
            }
        }
        let pg;
        try {
            pg = await samplePg(client, context);
        }
        catch {
            pg = { status: 'UNAVAILABLE', reason: 'PG_READ_ONLY_SAMPLE_FAILED' };
            omissions.add('PG_NOT_OBSERVED');
        }
        const vus = sampleVus(context.cfg.k6JsonFile, now(), Math.max(context.intervalMs * 2, 5000));
        if (vus.status !== 'OBSERVED')
            omissions.add('FRESH_VUS_NOT_OBSERVED');
        const sutPool = samplePool(context.cfg.poolSampleFile, now(), Math.max(context.intervalMs * 2, 5000));
        if (sutPool.status !== 'OBSERVED')
            omissions.add('SUT_POOL_QUEUE_NOT_OBSERVED');
        const host = sampleHost();
        samples.push({ at: new Date(startedSample).toISOString(), elapsedMs: startedSample - startedAt, sampleDurationMs: now() - startedSample, host, roles, pg, vus, sutPool });
        if (now() - startedAt >= context.durationSeconds * 1000)
            break;
        await sleep(Math.min(context.intervalMs, context.durationSeconds * 1000 - (now() - startedAt)));
    } while (samples.length < 601);
    const first = samples[0], hardware = { host: { cpus: first.host.cpus, memoryTotalBytes: first.host.memoryTotalBytes, cgroupMemoryMax: first.host.cgroup?.memoryMaxBytes, cgroupCpuMax: first.host.cgroup?.cpuMax },
        roles: Object.fromEntries(Object.entries(first.roles).map(([role, r]) => [role, { status: r.status, kind: r.kind,
                limits: r.kind === 'docker' ? r.limits : r.cgroup ? { memoryMaxBytes: r.cgroup.memoryMaxBytes, cpuMax: r.cgroup.cpuMax } : null, imageId: r.imageId }])) };
    return { kind: 'BOUNDED_READ_ONLY_MONITORING', purpose: context.cfg.purpose, startedAt: new Date(startedAt).toISOString(), endedAt: new Date(now()).toISOString(),
        intervalMs: context.intervalMs, durationRequestedSeconds: context.durationSeconds, samples, omissions: [...omissions].sort(),
        observedHardware: hardware, observedHardwareSha256: sha256(hardware),
        status: 'CAPTURED_REVIEW_REQUIRED', fullLoadResult: false,
        limitations: ['No workload was started by this collector. Plumbing capture never establishes 100/1000-VU readiness or NFR-05.',
            'Review sample gaps, role placement/capacity, k6 VU coverage during steady, and clean before/after snapshots; no bare validity flags are emitted.',
            'Node-pg application pool queue time and per-request errors/throughput require application/k6 evidence; PG wait counts cannot substitute.',
            'k6 JSON is tailed to last 1 MiB; missing/stale points remain unavailable, never inferred from identity counts or configured VUs.'] };
}
function makePool(context) {
    const { Pool } = require(path.join(process.env.S7_BACKEND_DIR || path.join(ROOT, 'backend'), 'node_modules/pg'));
    return new Pool({ connectionString: context.url, max: 1, connectionTimeoutMillis: 5000, idleTimeoutMillis: 5000,
        options: `-c search_path=${context.schema} -c timezone=UTC -c statement_timeout=10000 -c default_transaction_read_only=on -c application_name=s7_load_evidence` });
}
module.exports = { ROOT, TABLES, sha256, readPrivate, readPrivateJsonSource, reservePrivate, validateConfig, sourceMetadata, readView, compareSeedRows, captureSnapshot,
    hostSample, pidSample, participantSample, readK6Vus, readPoolSample, pgSample, collectMonitoring, makePool };
