// Bind the new peer-accepted handoff without rewriting canonical/candidate history.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const runtimeSha = '7a27daa6b7ca6c1b5bfce26efc7b0c5ea8c37c86'
const zipSha256 = '0977aac65b49774b826b17c13e8b82b19ed3cae95b5ac2f8b7b80bc07eb33e5a'
const reportSha256 = '57ffecb401da919b64af763ac1a04d7e16c2eaa7659e7d26a87d7f1ac3975bb9'
const peerReference = 'https://github.com/edutrack-lms/edutrack-lms/pull/168#issuecomment-7121809020'
const canonicalDirectory = path.resolve(__dirname, '../../../docs/evidence/sprint7-an-canonical-ui-20261125')

function bindAcceptedPack(report, key, rawBytes, expectedBytes, canonicalRawBytes, canonicalExpectedBytes) {
  const pack = report.packs.find(p => p.key === key)
  assert.ok(pack)
  assert.equal(hash(rawBytes), pack.rawSha256, 'OFFICIAL_RAW_BYTES_CHANGED')
  assert.equal(hash(expectedBytes), pack.expectedSha256, 'OFFICIAL_EXPECTED_BYTES_CHANGED')
  const raw = JSON.parse(rawBytes), expected = JSON.parse(expectedBytes)
  assert.equal(raw.asOf, pack.asOf, 'RAW_CLOCK_MISMATCH')
  assert.equal(expected.asOf, pack.asOf, 'EXPECTED_CLOCK_MISMATCH')
  assert.equal(expected.rawInputSha256, pack.rawSha256, 'EXPECTED_RAW_BINDING_MISMATCH')
  assert.equal(raw.independentFromImplementation, true, 'ACCEPTED_RAW_REQUIRED')
  assert.equal(expected.independentFromImplementation, true)
  assert.equal(expected.kind, 'INDEPENDENT_SPRINT7_EXPECTED')
  assert.equal(expected.source.transcriptionPeerReview, 'ACCEPTED', 'PEER_ACCEPTANCE_REQUIRED')
  assert.equal(expected.source.transcriptionPeerReference, peerReference)
  assert.equal(expected.source.transcriptionPeerReviewerGitHub, '52400054')
  assert.equal(expected.source.sha, 'b3173bbb8a45d72801d581851742b26e8f87049e')
  const oldRaw = JSON.parse(canonicalRawBytes), oldExpected = JSON.parse(canonicalExpectedBytes)
  assert.equal(hash(canonicalRawBytes), expected.source.reviewedCanonicalRawSha256)
  assert.equal(hash(canonicalExpectedBytes), expected.source.reviewedCanonicalExpectedSha256)
  const omit = (obj, fields) => Object.fromEntries(Object.entries(obj).filter(([k]) => !fields.includes(k)))
  assert.deepEqual(omit(raw, ['author', 'independentFromImplementation']), omit(oldRaw, ['author', 'independentFromImplementation']), 'BUSINESS_INPUT_CHANGED')
  assert.deepEqual(omit(expected, ['rawInputSha256', 'source']), omit(oldExpected, ['rawInputSha256', 'source']), 'ORACLE_ASSERTIONS_CHANGED')
  for (const request of raw.requests) {
    const bodies = expected.cases.filter(c => c.channel === 'api' && c.pointer === '/api/' + request.id + '/body')
    assert.equal(bodies.length, 1, 'WHOLE_BODY_EXPECTATION_REQUIRED')
    assert.equal(bodies[0].expected.generatedAt, pack.asOf)
  }
  return { pack, raw, expected, rawBytes, expectedBytes }
}

function readHandoff(directory) {
  const reportBytes = fs.readFileSync(path.join(directory, 'report.json'))
  assert.equal(hash(reportBytes), reportSha256, 'OFFICIAL_REPORT_CHANGED')
  const report = JSON.parse(reportBytes)
  assert.equal(report.checkoutSha, runtimeSha)
  assert.equal(report.technical, false)
  assert.equal(report.status, 'COMPARISON_PASS')
  assert.deepEqual(report.packs.map(p => p.key), ['AB', 'C', 'D'])
  const manifestBytes = fs.readFileSync(path.join(directory, 'manifest.json'))
  assert.equal(hash(manifestBytes), 'c894985044dc3fe1d036cf8ec29fa1fa08f6a9eaaef67a383125025d8e8c7562')
  const manifest = JSON.parse(manifestBytes)
  for (const file of manifest.files) {
    assert.match(file.path, /^(?:(?:AB|C|D)\/(?:raw|expected|actual|comparison)\.json|[a-z-]+\.(?:json|txt))$/)
    const bytes = fs.readFileSync(path.join(directory, file.path))
    assert.equal(bytes.length, file.bytes)
    assert.equal(hash(bytes), file.sha256, 'HANDOFF_MANIFEST_FILE_CHANGED')
  }
  const packs = report.packs.map(pack => {
    const read = kind => fs.readFileSync(path.join(directory, pack.key, kind + '.json'))
    const old = kind => fs.readFileSync(path.join(canonicalDirectory, pack.key, kind + '.json'))
    const bound = bindAcceptedPack(report, pack.key, read('raw'), read('expected'), old('raw'), old('expected'))
    const actualBytes = read('actual')
    assert.equal(hash(actualBytes), pack.actualSha256)
    return { ...bound, actualBytes }
  })
  return { report, reportBytes, manifestBytes, packs }
}
module.exports = { hash, runtimeSha, zipSha256, reportSha256, peerReference, bindAcceptedPack, readHandoff }
