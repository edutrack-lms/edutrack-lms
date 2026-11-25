// Offline controls for immutable canonical input/clock binding; no database or browser.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { bindPack } = require('./canonical-ui.cjs')
const directory = path.resolve(__dirname, '../../../docs/evidence/sprint7-an-canonical-ui-20261125')
const canonicalBytes = fs.readFileSync(path.join(directory, 'canonical-inputs.json'))
const canonical = JSON.parse(canonicalBytes)
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const input = key => ({ raw: fs.readFileSync(path.join(directory, key, 'raw.json')),
  expected: fs.readFileSync(path.join(directory, key, 'expected.json')) })

for (const key of ['AB', 'C', 'D']) test(key + ' retains exact canonical bytes, source and historical acceptance', () => {
  const bytes = input(key), before = JSON.stringify(canonical)
  const result = bindPack(canonical, key, bytes.raw, bytes.expected)
  assert.equal(result.raw.independentFromImplementation, false)
  assert.equal(result.expected.source.transcriptionPeerReview, 'PENDING')
  assert.equal(canonical.officialPass, 0)
  assert.equal(JSON.stringify(canonical), before)
  assert.deepEqual(bytes.raw, input(key).raw)
  assert.deepEqual(bytes.expected, input(key).expected)
})

test('even a whitespace/EOL-only change to raw or expected is rejected', () => {
  const bytes = input('C')
  assert.throws(() => bindPack(canonical, 'C', Buffer.concat([bytes.raw, Buffer.from('\n')]), bytes.expected), /CANONICAL_RAW_BYTES_CHANGED/)
  assert.throws(() => bindPack(canonical, 'C', bytes.raw, Buffer.from(bytes.expected.toString().replaceAll('\n', '\r\n'))), /CANONICAL_EXPECTED_BYTES_CHANGED/)
})

// Re-hashing an in-memory negative control must not hide broken clock/body/source bindings.
function changedExpected(change) {
  const bytes = input('D'), copy = structuredClone(canonical), expected = JSON.parse(bytes.expected)
  change(expected)
  const changed = Buffer.from(JSON.stringify(expected))
  copy.packs.find(p => p.key === 'D').expectedSha256 = hash(changed)
  return () => bindPack(copy, 'D', bytes.raw, changed)
}
test('clock text is strict, including fractional-second precision', () => {
  assert.throws(changedExpected(expected => { expected.asOf = expected.asOf.replace('.000Z', 'Z') }), /EXPECTED_CLOCK_MISMATCH/)
})
test('expected must bind the exact raw hash', () => {
  assert.throws(changedExpected(expected => { expected.rawInputSha256 = '0'.repeat(64) }), /EXPECTED_RAW_BINDING_MISMATCH/)
})
test('partial field assertions cannot replace a missing whole-body oracle', () => {
  assert.throws(changedExpected(expected => { expected.cases = expected.cases.filter(c => !c.id.endsWith('-BODY')) }), /WHOLE_BODY_EXPECTATION_REQUIRED/)
})
test('an oracle from a different source SHA is rejected', () => {
  assert.throws(changedExpected(expected => { expected.source.sha = '0'.repeat(40) }), assert.AssertionError)
})
