const test = require('node:test');
const assert = require('node:assert/strict');
const { readCourse, percentage } = require('../services/analytics-read.service');
const { parseQuery } = require('../routes/advanced-analytics.routes');
const courseId = '10000000-0000-4000-8000-000000000001';
const user = { id: 'owner', role: 'instructor' };
function database({ owner = 'owner', missing = false, failCommit = false, failRollback = false } = {}) {
    const calls = [];
    const client = {
        async query(sql) {
            calls.push(sql);
            if (sql === 'COMMIT' && failCommit) throw Object.assign(new Error('private SQL'), { code: '08006' });
            if (sql === 'ROLLBACK' && failRollback) throw new Error('rollback failed');
            return { rows: missing ? [] : [{ instructor_id: owner }] };
        },
        release(error) { calls.push(error ? 'RELEASE_BROKEN' : 'RELEASE'); },
    };
    return { calls, connect: async () => client };
}
test('consistent read commits after authorization with one fixed UTC instant', async () => {
    const db = database();
    const result = await readCourse(db, courseId, user, async (client, at) => {
        await client.query('AGGREGATE'); return { at };
    }, { clock: () => new Date('2026-11-09T12:00:00Z') });
    assert.equal(result.generatedAt, result.at);
    assert.deepEqual(db.calls, ['BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY', 'SELECT instructor_id FROM courses WHERE id=$1', 'AGGREGATE', 'COMMIT', 'RELEASE']);
});
test('missing/foreign course are checked before disabled flag and aggregates', async () => {
    for (const [config, code] of [[{ missing: true }, 'NOT_FOUND'], [{ owner: 'other' }, 'FORBIDDEN'], [{}, 'ADVANCED_ANALYTICS_DISABLED']]) {
        const db = database(config);
        await assert.rejects(() => readCourse(db, courseId, user, () => assert.fail('aggregate must not run'), { enabled: false }), { code });
        assert.deepEqual(db.calls.slice(-2), ['ROLLBACK', 'RELEASE']);
    }
});
test('admin may read a foreign course and student cannot open a transaction', async () => {
    await readCourse(database({ owner: 'other' }), courseId, { ...user, role: 'admin' }, async () => ({}));
    const db = database();
    await assert.rejects(() => readCourse(db, courseId, { ...user, role: 'student' }, () => ({})), { code: 'FORBIDDEN' });
    assert.deepEqual(db.calls, []);
});
test('aggregate/commit failures are sanitized, rolled back and client released', async () => {
    for (const config of [{}, { failCommit: true }, { failRollback: true }]) {
        const db = database(config);
        await assert.rejects(() => readCourse(db, courseId, user, async () => {
            if (!config.failCommit) throw Object.assign(new Error('password and SQL'), { code: '42P01' });
            return {};
        }), error => error.code === 'INTERNAL_ERROR' && error.status === 500 && !error.message.includes('password'));
        assert.deepEqual(db.calls.slice(-2), ['ROLLBACK', config.failRollback ? 'RELEASE_BROKEN' : 'RELEASE']);
    }
});
test('connection failure and invalid server clock cannot disclose driver details', async () => {
    await assert.rejects(() => readCourse({ connect: async () => { throw new Error('private host'); } }, courseId, user, () => ({})), { code: 'INTERNAL_ERROR' });
    await assert.rejects(() => readCourse(database(), courseId, user, () => ({}), { clock: () => new Date('invalid') }), { code: 'INTERNAL_ERROR' });
});
test('counts round half-up and preserve null versus zero', () => {
    assert.equal(percentage(0, 0), null); assert.equal(percentage(0, 3), 0);
    assert.equal(percentage(1, 3), 33.33); assert.equal(percentage(2, 3), 66.67);
    assert.equal(percentage(1, 32), 3.13);
});
test('query parser rejects repeated, nested, unsafe, unknown and malformed input', () => {
    assert.deepEqual(parseQuery({}), { page: 1, limit: 20 });
    assert.deepEqual(parseQuery({}, { overview: true }), {});
    assert.deepEqual(parseQuery({ riskLevel: 'HIGH_RISK' }, { risk: true }), { page: 1, limit: 20, riskLevel: 'HIGH_RISK' });
    for (const q of [{ page: ['1', '2'] }, { limit: {} }, { page: '0' }, { page: '1.2' }, { limit: '101' },
        { page: '9007199254740991', limit: '100' }, { limit: '1e2' }, { search: 'abc' }, { 'page[x]': '1' }])
        assert.throws(() => parseQuery(q), { code: 'INVALID_REQUEST' });
    assert.throws(() => parseQuery({ page: '1' }, { overview: true }), { code: 'INVALID_REQUEST' });
    for (const riskLevel of ['HIGH', ['ALL', 'HIGH_RISK'], {}])
        assert.throws(() => parseQuery({ riskLevel }, { risk: true }), { code: 'INVALID_REQUEST' });
});
