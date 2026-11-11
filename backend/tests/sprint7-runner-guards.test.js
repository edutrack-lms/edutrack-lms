const test = require('node:test');
const assert = require('node:assert/strict');
const { validateTarget } = require('../../scripts/sprint7-backend-check.cjs');
test('S7 runner accepts only explicit loopback S7 test database URLs', () => {
    assert.equal(validateTarget('postgresql://127.0.0.1/edutrack_s7_quan_test'), 'postgresql://127.0.0.1/edutrack_s7_quan_test');
    for (const url of ['postgresql://example.test/edutrack_s7_quan_test', 'postgresql://127.0.0.1/production',
        'postgresql://127.0.0.1/edutrack_s7_quan_test?host=example.test', 'postgresql://127.0.0.1/edutrack_s7_quan_test#fragment',
        'http://127.0.0.1/edutrack_s7_quan_test']) assert.throws(() => validateTarget(url));
});
