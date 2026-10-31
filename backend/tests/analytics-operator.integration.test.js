const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { Pool } = require('pg');
const { captureDailySnapshot } = require('../services/analytics-snapshot.service');
const { deleteContent } = require('../services/content-history.service');
const { roleReport } = require('../scripts/lib/analytics-db-preflight');

const url = process.env.ANALYTICS_TEST_DATABASE_URL ||
    (process.env.CI === 'true' ? process.env.DATABASE_URL : null);
const root = path.join(__dirname, '../..');
const quote = value => '"' + value.replaceAll('"', '""') + '"';
const deferred = () => {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    return { promise, resolve };
};

async function withOperator(action) {
    const schema = 's6_operator_' + randomUUID().replaceAll('-', '');
    const control = new Pool({ connectionString: url });
    const options = `-c search_path=${schema},public -c statement_timeout=10000`;
    const db = new Pool({ connectionString: url, options });
    const roles = [];
    let operatorPool;
    try {
        await control.query(`CREATE SCHEMA ${quote(schema)}`);
        for (const name of readdirSync(path.join(root, 'migrations')).filter(n => n.endsWith('.sql')).sort())
            await db.query(readFileSync(path.join(root, 'migrations', name), 'utf8'));
        const runtime = schema + '_r', operator = schema + '_o';
        const passwords = new Map();
        for (const role of [runtime, operator]) {
            const password = randomBytes(24).toString('hex');
            passwords.set(role, password);
            const statement = (await control.query(`SELECT format(
                'CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L',
                $1::text,$2::text) AS sql`, [role, password])).rows[0].sql;
            await control.query(statement);
            roles.push(role);
        }
        const grants = readFileSync(path.join(root, 'scripts/sql/grant-sprint6-access.sql'), 'utf8')
            .split('\n').filter(line => !line.startsWith('\\')).join('\n')
            .replaceAll(':"target_schema"', quote(schema))
            .replaceAll(':"runtime_role"', quote(runtime))
            .replaceAll(':"snapshot_role"', quote(operator));
        await db.query(grants);
        const operatorUrl = new URL(url);
        operatorUrl.username = operator;
        operatorUrl.password = passwords.get(operator);
        operatorPool = new Pool({ connectionString: operatorUrl.toString(), options });
        const actor = (await db.query(`INSERT INTO users(name,email,password_hash,role)
            VALUES('Owner','owner@s6-operator.test','test-only','instructor') RETURNING id,role`)).rows[0];
        const courseId = (await db.query(`INSERT INTO courses(title,instructor_id,status)
            VALUES('Operator capture',$1,'published') RETURNING id`, [actor.id])).rows[0].id;
        const client = await db.connect();
        try {
            assert.equal((await roleReport(client, runtime, 'runtime')).status, 'PASS');
            assert.equal((await roleReport(client, operator, 'snapshot')).status, 'PASS');
        } finally { client.release(); }
        await action({ db, operatorPool, actor, courseId });
    } finally {
        if (operatorPool) await operatorPool.end();
        await db.end();
        await control.query(`DROP SCHEMA IF EXISTS ${quote(schema)} CASCADE`);
        for (const role of roles.reverse()) await control.query(`DROP ROLE ${quote(role)}`);
        await control.end();
    }
}

// Pause only after the real SQL statement has acquired its PostgreSQL lock.
function pauseAfter(pool, marker) {
    const reached = deferred(), resume = deferred();
    return {
        reached: reached.promise,
        resume: resume.resolve,
        db: { connect: async () => {
            const client = await pool.connect();
            const pid = (await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
            let paused = false;
            return {
                query: async (...args) => {
                    const result = await client.query(...args);
                    if (!paused && typeof args[0] === 'string' && args[0].includes(marker)) {
                        paused = true;
                        reached.resolve(pid);
                        await resume.promise;
                    }
                    return result;
                },
                release: error => client.release(error),
            };
        } },
    };
}

function identifyConnection(pool) {
    const connected = deferred();
    return {
        connected: connected.promise,
        db: { connect: async () => {
            const client = await pool.connect();
            connected.resolve((await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid);
            return client;
        } },
    };
}

async function assertBlockedBy(db, waitingPid, blockingPid) {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
        const blocked = (await db.query('SELECT $2::int=ANY(pg_blocking_pids($1)) AS blocked',
            [waitingPid, blockingPid])).rows[0].blocked;
        if (blocked) return;
        await delay(10);
    }
    assert.fail('The competing operation must wait for the course transaction lock');
}

async function assertDeletedWithAudit(db, courseId, actorId) {
    assert.equal((await db.query('SELECT count(*)::int AS n FROM courses WHERE id=$1', [courseId])).rows[0].n, 0);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM analytics_snapshots WHERE course_id=$1', [courseId])).rows[0].n, 0);
    const audit = (await db.query('SELECT actor_id,action,resource_id FROM audit_logs')).rows;
    assert.deepEqual(audit, [{ actor_id: actorId, action: 'course.deleted', resource_id: courseId }]);
}

test('trusted snapshot operator captures frozen batches with UPDATE(id), not snapshot UPDATE',
    { skip: !url, timeout: 30000 }, async () => withOperator(async ({ db, operatorPool, actor, courseId }) => {
        // UPDATE(id) is a real write capability, even when granted for FOR SHARE.
        const unused = (await db.query(`INSERT INTO courses(title,instructor_id,status)
            VALUES('Unreferenced course',$1,'draft') RETURNING id`, [actor.id])).rows[0].id;
        const replacement = randomUUID();
        assert.equal((await operatorPool.query('UPDATE courses SET id=$1 WHERE id=$2', [replacement, unused])).rowCount, 1);
        await assert.rejects(operatorPool.query('UPDATE courses SET title=title WHERE id=$1', [courseId]), { code: '42501' });
        const captures = await Promise.all(Array.from({ length: 3 }, () => captureDailySnapshot(operatorPool, courseId, '2026-11-01')));
        assert.equal(captures.filter(result => result.created).length, 1);
        assert.equal(captures[0].items.length, 6);
        for (const captured of captures) assert.deepEqual(captured.items, captures[0].items);
        const retry = await captureDailySnapshot(operatorPool, courseId, '2026-11-01');
        assert.equal(retry.created, false);
        assert.deepEqual(retry.items, captures[0].items);
        for (const sql of ['UPDATE analytics_snapshots SET metric_value=0',
            'DELETE FROM analytics_snapshots', 'TRUNCATE analytics_snapshots'])
            await assert.rejects(operatorPool.query(sql), { code: '42501' });
        assert.equal((await db.query('SELECT count(*)::int AS n FROM audit_logs')).rows[0].n, 0);
    }));

test('capture winning the course lock completes before delete cascades snapshots and retains audit',
    { skip: !url, timeout: 30000 }, async () => withOperator(async ({ db, operatorPool, actor, courseId }) => {
        const captureGate = pauseAfter(operatorPool, 'FROM courses WHERE id=$1 FOR SHARE');
        const deleteConnection = identifyConnection(db);
        const capture = captureDailySnapshot(captureGate.db, courseId, '2026-11-01');
        const captureOutcome = capture.then(value => ({ value }), error => ({ error }));
        let deletion;
        try {
            const capturePid = await captureGate.reached;
            deletion = deleteContent(deleteConnection.db, 'course', courseId, actor);
            deletion.catch(() => {});
            await assertBlockedBy(db, await deleteConnection.connected, capturePid);
            captureGate.resume();
            const result = await captureOutcome;
            assert.equal(result.error, undefined);
            assert.equal(result.value.created, true);
            assert.equal(result.value.items.length, 6);
            await deletion;
            await assertDeletedWithAudit(db, courseId, actor.id);
        } finally {
            captureGate.resume();
            await Promise.allSettled([capture, deletion].filter(Boolean));
        }
    }));

test('delete winning the course lock makes concurrent capture return NOT_FOUND without partial rows',
    { skip: !url, timeout: 30000 }, async () => withOperator(async ({ db, operatorPool, actor, courseId }) => {
        const deleteGate = pauseAfter(db, 'DELETE FROM courses WHERE id=$1');
        const captureConnection = identifyConnection(operatorPool);
        const deletion = deleteContent(deleteGate.db, 'course', courseId, actor);
        deletion.catch(() => {});
        let capture;
        try {
            const deletePid = await deleteGate.reached;
            capture = captureDailySnapshot(captureConnection.db, courseId, '2026-11-01');
            const outcome = capture.then(value => ({ value }), error => ({ error }));
            await assertBlockedBy(db, await captureConnection.connected, deletePid);
            deleteGate.resume();
            await deletion;
            const result = await outcome;
            assert.equal(result.value, undefined);
            assert.equal(result.error.code, 'NOT_FOUND');
            await assertDeletedWithAudit(db, courseId, actor.id);
        } finally {
            deleteGate.resume();
            await Promise.allSettled([capture, deletion].filter(Boolean));
        }
    }));
