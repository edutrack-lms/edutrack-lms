// Offline negative controls: provenance-only handoff changes must not alter the oracle or rows.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { hash, readHandoff, bindAcceptedPack } = require('./accepted-handoff.cjs')
const root = path.resolve(__dirname, '../../..')
const directory = path.join(root, 'docs/evidence/sprint7-an-official-ui-20261125/source-handoff')
const previous = path.join(root, 'docs/evidence/sprint7-an-canonical-ui-20261125')
const handoff = readHandoff(directory)
function sources(key) {
  const read = (dir, kind) => fs.readFileSync(path.join(dir, key, kind + '.json'))
  return { raw: read(directory, 'raw'), expected: read(directory, 'expected'), oldRaw: read(previous, 'raw'), oldExpected: read(previous, 'expected') }
}
for (const key of ['AB', 'C', 'D']) test(key + ': new accepted hashes retain all reviewed business inputs and assertions', () => {
  const bytes = sources(key), before = JSON.stringify(handoff.report)
  const bound = bindAcceptedPack(handoff.report, key, bytes.raw, bytes.expected, bytes.oldRaw, bytes.oldExpected)
  assert.equal(bound.raw.independentFromImplementation, true)
  assert.equal(JSON.parse(bytes.oldRaw).independentFromImplementation, false)
  assert.equal(bound.expected.source.transcriptionPeerReview, 'ACCEPTED')
  assert.equal(JSON.stringify(handoff.report), before)
  assert.deepEqual(bytes.raw, sources(key).raw)
})
function negative(change) {
  const bytes = sources('D'), raw = JSON.parse(bytes.raw), expected = JSON.parse(bytes.expected)
  change(raw, expected)
  const rawBytes = Buffer.from(JSON.stringify(raw))
  expected.rawInputSha256 = hash(rawBytes)
  const expectedBytes = Buffer.from(JSON.stringify(expected))
  const report = structuredClone(handoff.report), pack = report.packs.find(p => p.key === 'D')
  pack.rawSha256 = hash(rawBytes); pack.expectedSha256 = hash(expectedBytes)
  return () => bindAcceptedPack(report, 'D', rawBytes, expectedBytes, bytes.oldRaw, bytes.oldExpected)
}
test('EOL/whitespace changes fail byte hashes before parsing', () => {
  const b = sources('C')
  assert.throws(() => bindAcceptedPack(handoff.report, 'C', Buffer.concat([b.raw, Buffer.from('\n')]), b.expected, b.oldRaw, b.oldExpected), /OFFICIAL_RAW_BYTES_CHANGED/)
  assert.throws(() => bindAcceptedPack(handoff.report, 'C', b.raw, Buffer.from(b.expected.toString().replaceAll('\n', '\r\n')), b.oldRaw, b.oldExpected), /OFFICIAL_EXPECTED_BYTES_CHANGED/)
})
test('an unaccepted raw flag cannot be promoted by merely rebinding hashes', () => {
  assert.throws(negative(raw => { raw.independentFromImplementation = false }), /ACCEPTED_RAW_REQUIRED/)
})
test('missing peer acceptance fails even with valid byte hashes', () => {
  assert.throws(negative((raw, expected) => { expected.source.transcriptionPeerReview = 'PENDING' }), /PEER_ACCEPTANCE_REQUIRED/)
})
test('clock is strict including fractional-second precision', () => {
  assert.throws(negative((raw, expected) => { expected.asOf = expected.asOf.replace('.000Z', 'Z') }), /EXPECTED_CLOCK_MISMATCH/)
})
test('a third progress UUID set cannot hide inside metadata-only derivation', () => {
  assert.throws(negative(raw => { raw.tables.lesson_progress[0].id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }), /BUSINESS_INPUT_CHANGED/)
})
test('changing expected progress is rejected even after rehashing', () => {
  assert.throws(negative((raw, expected) => { expected.cases.find(c => c.id.endsWith('-BODY')).expected.items[0].metrics.courseProgress.percent = 99 }), /ORACLE_ASSERTIONS_CHANGED/)
})
