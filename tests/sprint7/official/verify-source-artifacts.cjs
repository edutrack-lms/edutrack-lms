// Offline documentation provenance check. Does not start the app, browser or database.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')

const root = path.resolve(__dirname, '../../..')
const evidence = 'docs/evidence/sprint7-an-alignment-20261120'
const historicalCommit = '06c3fe3403db353b1df64e26e39ebeee3f6ee71f'
const git = (...args) => execFileSync('git', args, { cwd: root, stdio: ['pipe', 'pipe', 'pipe'] })
const blob = file => git('show', historicalCommit + ':' + file)
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const readJson = bytes => JSON.parse(bytes.toString('utf8'))
// latin1 round-trips every byte. No Unicode, timestamp or whitespace normalization.
const toLf = bytes => Buffer.from(bytes.toString('latin1').replaceAll('\r\n', '\n'), 'latin1')
const toCrlf = bytes => Buffer.from(bytes.toString('latin1').replaceAll('\n', '\r\n'), 'latin1')
const payloads = bytes => [...bytes.toString('utf8').matchAll(/```json\s*([\s\S]*?)```/g)].map(m => JSON.parse(m[1]))

function describe(bytes, eol) {
  let crlfCount = 0, lfCount = 0, bareCrCount = 0
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 13) {
      if (bytes[i + 1] === 10) { crlfCount++; i++ } else bareCrCount++
    } else if (bytes[i] === 10) lfCount++
  }
  assert.equal(bareCrCount, 0, 'Bare CR is not part of this conversion')
  assert.equal(eol === 'LF' ? crlfCount : lfCount, 0, 'Unexpected or mixed EOL')
  assert.deepEqual(Buffer.from(bytes.toString('utf8')), bytes, 'Sources must remain valid UTF-8')
  assert.notDeepEqual(bytes.subarray(0, 3), Buffer.from([239, 187, 191]), 'Historical sources have no BOM')
  return { sha256: hash(bytes), byteLength: bytes.length, eol, crlfCount, lfCount, bareCrCount }
}

function cleanBlobId(file, bytes) {
  return execFileSync('git', ['hash-object', '--path=' + file, '--stdin'], {
    cwd: root, input: bytes, stdio: ['pipe', 'pipe', 'pipe'],
  }).toString('utf8').trim()
}

function verify(manifest = readJson(fs.readFileSync(path.join(root, evidence, 'source-artifact-manifest.json')))) {
  assert.equal(manifest.kind, 'SPRINT7_SOURCE_ARTIFACT_EOL_BINDING')
  assert.equal(manifest.historicalEvidenceCommit, historicalCommit)
  assert.equal(manifest.conversion.id, 'CRLF_TO_LF_BYTES_V1')
  const intake = readJson(blob(evidence + '/intake-manifest.json'))
  const report = readJson(blob(evidence + '/comparison.json'))
  assert.equal(manifest.documents.length, 3)
  assert.equal(manifest.patch.path, evidence + '/timestamp-alignment.patch')
  const patch = blob(manifest.patch.path)
  assert.equal(hash(patch), intake.source.patchSha256)
  assert.equal(manifest.patch.sha256, intake.source.patchSha256)
  const expectedProtected = git('ls-tree', '-r', '--name-only', historicalCommit, '--', evidence)
    .toString('utf8').trim().split('\n')
  assert.deepEqual(manifest.protectedHistoricalArtifacts.map(item => item.path), expectedProtected)
  for (const item of manifest.protectedHistoricalArtifacts) {
    const bytes = blob(item.path)
    assert.equal(hash(bytes), item.gitBlobSha256, 'Historical blob hash: ' + item.path)
    const blobId = git('rev-parse', historicalCommit + ':' + item.path).toString('utf8').trim()
    assert.equal(cleanBlobId(item.path, fs.readFileSync(path.join(root, item.path))), blobId,
      'Historical artifact changed: ' + item.path)
  }
  for (const [file, digest] of Object.entries(report.runnerSha256)) {
    assert.equal(hash(fs.readFileSync(path.join(__dirname, file))), digest, 'Historical runner changed: ' + file)
  }

  // Override local EOL settings for this reconstruction only. Keep global config unchanged.
  const cache = path.join(root, 'frontend/node_modules/.cache')
  fs.mkdirSync(cache, { recursive: true })
  const scratch = fs.mkdtempSync(path.join(cache, 's7-eol-proof-'))
  for (const [i, entry] of manifest.documents.entries()) {
    const source = intake.source.documents[i]
    assert.equal(entry.sourcePath, source.path)
    assert.equal(entry.base.path, source.path)
    assert.equal(entry.base.commit, source.baseSha)
    const base = git('show', source.baseSha + ':' + source.path)
    assert.equal(hash(base), source.beforeSha256)
    const { commit, path: sourcePath, ...baseDescription } = entry.base
    assert.deepEqual(baseDescription, describe(base, 'LF'))
    const file = path.join(scratch, source.path)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, base)
  }
  const patchFile = path.join(scratch, 'timestamp-alignment.patch')
  fs.writeFileSync(patchFile, patch)
  const directory = path.relative(root, scratch).replaceAll('\\', '/')
  const options = ['-c', 'core.autocrlf=false', '-c', 'core.eol=lf', 'apply']
  git(...options, '--check', '--directory=' + directory, patchFile)
  git(...options, '--directory=' + directory, patchFile)

  const artifactPaths = ['source-artifacts/sprint7-contract.md', 'source-artifacts/openapi-spec.yaml', 'expected-source.md']
  let expectedPayloadCount = 0
  for (const [i, entry] of manifest.documents.entries()) {
    const lf = fs.readFileSync(path.join(scratch, entry.sourcePath))
    const runBytes = toCrlf(lf)
    assert.equal(hash(runBytes), intake.source.documents[i].afterSha256, 'Reconstructed run hash mismatch')
    const { recordedAt, ...runDescription } = entry.runSourceBytes
    assert.equal(recordedAt, evidence + '/intake-manifest.json#/source/documents/' + i + '/afterSha256')
    assert.deepEqual(runDescription, describe(runBytes, 'CRLF'))
    assert.deepEqual(toLf(runBytes), lf)
    assert.deepEqual(toCrlf(toLf(runBytes)), runBytes)
    assert.equal(entry.conversionChecks.onlyCrlfToLf, true)
    assert.equal(entry.conversionChecks.reverseLfToCrlfReproducesRunBytes, true)
    const { path: artifactPath, existingCommit, status, ...artifactDescription } = entry.publishedArtifactBytes
    assert.equal(artifactPath, evidence + '/' + artifactPaths[i])
    assert.deepEqual(artifactDescription, describe(lf, 'LF'))
    const working = fs.readFileSync(path.join(root, artifactPath))
    const artifact = i === 2 ? blob(artifactPath) : working
    if (i === 2) {
      assert.equal(existingCommit, historicalCommit)
      assert.equal(hash(runBytes), intake.source.documentSha256)
      const runPayloads = payloads(runBytes), lfPayloads = payloads(lf)
      assert.equal(runPayloads.length, 5)
      assert.deepEqual(runPayloads, lfPayloads)
      const ab = readJson(blob(evidence + '/AB/projection.json'))
      const d = readJson(blob(evidence + '/D/projection.json'))
      assert.deepEqual(ab.projections.map(p => p.expected), lfPayloads.slice(0, 2))
      assert.deepEqual(d.projections.map(p => p.expected), lfPayloads.slice(4))
      expectedPayloadCount = runPayloads.length
    } else assert.equal(status, 'NEW_LF_ARTIFACT_FOR_THIS_METADATA_ADDENDUM')
    assert.deepEqual(artifact, lf, 'Published artifact must differ only by CRLF to LF conversion')
    // Use the clean filter without writing objects or staging, including the existing CRLF checkout copy.
    const expectedBlobId = execFileSync('git', ['hash-object', '--stdin'], { cwd: root, input: lf }).toString('utf8').trim()
    assert.equal(cleanBlobId(artifactPath, working), expectedBlobId)
    const attributes = git('check-attr', 'text', 'eol', '--', artifactPath).toString('utf8')
    assert.ok(attributes.includes(': text: set') && attributes.includes(': eol: lf'), 'Pin published artifact EOL to LF')
  }
  assert.equal(report.officialPass, 0)
  assert.equal(manifest.acceptanceUnchanged.officialPass, 0)
  assert.deepEqual(manifest.acceptanceUnchanged.api, report.counts.api)
  assert.deepEqual(manifest.acceptanceUnchanged.ui, report.counts.ui)
  for (const pack of report.packs) {
    const raw = blob(evidence + '/' + pack.pack + '/raw.json')
    assert.equal(hash(raw), pack.rawInputSha256)
    assert.equal(readJson(raw).asOf, pack.asOf)
  }
  return { status: 'PASS', scope: manifest.scope, historicalEvidenceCommit: historicalCommit,
    documentsVerified: 3, reversibleByteConversions: 3, expectedPayloadsUnchanged: expectedPayloadCount,
    historicalArtifactsUnchanged: expectedProtected.length, historicalRunnerHashesUnchanged: true,
    rawClockAssertionsUnchanged: true, publishedArtifactsPinnedLf: true, newApiUiDbRuns: 0,
    officialPass: 0, historicalCounts: report.counts, verifierSha256: hash(fs.readFileSync(__filename)) }
}

if (require.main === module) console.log(JSON.stringify(verify(), null, 2))
module.exports = { verify }
