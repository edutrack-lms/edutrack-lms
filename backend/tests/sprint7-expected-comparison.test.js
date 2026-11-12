const test = require('node:test');
const assert = require('node:assert/strict');
const { compareExpected, pointerValue } = require('../../scripts/lib/sprint7-expected-comparison.cjs');
function input() {
  return [{ version: 1, kind: 'INDEPENDENT_SPRINT7_EXPECTED', independentFromImplementation: true,
    author: 'Unit-test synthetic author; not official', rawInputSha256: 'a'.repeat(64), asOf: '2026-11-08T00:00:00Z',
    cases: [{ id: 'S7-MOD-01', dataset: 'S7-B', channel: 'api', pointer: '/overview/rate', expected: null }] },
  { version: 1, productSha: 'b'.repeat(40), rawInputSha256: 'a'.repeat(64), asOf: '2026-11-08T00:00:00Z',
    data: { overview: { rate: null } } }];
}
test('absent official expected remains pending with zero passes', () => {
  const r = compareExpected(null, null);
  assert.equal(r.status, 'PENDING_EXPECTED'); assert.equal(r.counts.pass, 0);
  assert.deepEqual(r.missingDatasets, ['S7-A', 'S7-B', 'S7-C', 'S7-D']);
});
test('provided cases may pass without falsely completing datasets or Sprint 7 acceptance', () => {
  const r = compareExpected(...input());
  assert.equal(r.status, 'COMPARISON_PASS'); assert.equal(r.sprint7Acceptance, 'PENDING');
  assert.deepEqual(r.missingDatasets, ['S7-A', 'S7-C', 'S7-D']);
});
test('null, zero, numeric strings and missing pointers cannot masquerade as equal', () => {
  for (const value of [0, '0', 'null', false]) {
    const [e, a] = input(); a.data.overview.rate = value;
    assert.equal(compareExpected(e, a).counts.fail, 1);
  }
  const [e, a] = input(); delete a.data.overview.rate;
  assert.equal(compareExpected(e, a).cases[0].reason, 'ACTUAL_POINTER_MISSING');
});
test('different fixture hash or asOf is invalid rather than a comparable result', () => {
  for (const field of ['rawInputSha256', 'asOf']) {
    const [e, a] = input(); a[field] = field === 'asOf' ? '2026-11-09T00:00:00Z' : 'c'.repeat(64);
    assert.throws(() => compareExpected(e, a), { code: 'EXPECTED_INPUT_INVALID' });
  }
});
test('an impossible calendar date cannot become a valid fixed clock by normalization', () => {
  const [e, a] = input(); e.asOf = a.asOf = '2026-02-31T00:00:00Z';
  assert.throws(() => compareExpected(e, a), { code: 'EXPECTED_INPUT_INVALID' });
});
test('duplicate IDs, absent oracle and undeclared independence are refused', () => {
  for (const mutate of [e => e.cases.push(e.cases[0]), e => delete e.cases[0].expected,
    e => e.independentFromImplementation = false, e => e.cases[0].dataset = 'mock']) {
    const [e, a] = input(); mutate(e);
    assert.throws(() => compareExpected(e, a), { code: 'EXPECTED_INPUT_INVALID' });
  }
});
test('JSON pointer escapes work without traversing inherited/prototype properties', () => {
  assert.deepEqual(pointerValue({ 'a/b': { '~key': 3 } }, '/a~1b/~0key'), { found: true, value: 3 });
  assert.equal(pointerValue({}, '/toString').found, false);
  assert.throws(() => pointerValue({}, '/__proto__/x'));
});
test('comparison reports contain no expected/actual values or arbitrary payload text', () => {
  const [e, a] = input(); a.data.overview.rate = 'private payload must not enter report';
  assert.ok(!JSON.stringify(compareExpected(e, a)).includes('private payload'));
});
