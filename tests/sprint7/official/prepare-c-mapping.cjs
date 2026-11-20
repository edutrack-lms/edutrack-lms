// Prepare a separate candidate for peer review. Does not load a DB or run API/UI checks.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')

const root = path.resolve(__dirname, '../../..')
const previousCommit = 'a9d3dfaaad0588205924465f37d9d81bca031b26'
const mappingCommit = 'f81fb53a6a8fcaa39a0f3e89d96c312f9d4c244b'
const historical = 'docs/evidence/sprint7-an-ground-truth-20261119/C/'
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const git = (...args) => execFileSync('git', args, { cwd: root })
const readBlob = (commit, file) => git('show', commit + ':' + file)
const jsonBytes = value => Buffer.from(JSON.stringify(value, null, 2) + '\n')
const pointerPart = key => String(key).replaceAll('~', '~0').replaceAll('/', '~1')

function prepare(output) {
  assert.ok(path.isAbsolute(output) && !fs.existsSync(output), 'Choose a new absolute output directory')
  const originalRawBytes = readBlob(previousCommit, historical + 'raw.json')
  const originalProjection = JSON.parse(readBlob(previousCommit, historical + 'projection.json'))
  assert.equal(digest(originalRawBytes), originalProjection.rawInputSha256)
  const originalRaw = JSON.parse(originalRawBytes)
  const documentBytes = readBlob(mappingCommit, 'docs/sprint7-ground-truth.md')
  // Canonicalize documentation EOL before parsing/hashing; raw input bytes are never normalized.
  const document = Buffer.from(documentBytes.toString('utf8').replaceAll('\r\n', '\n'))
  assert.equal(document.includes(13), false, 'Unexpected bare CR in mapping source')
  const text = document.toString('utf8')
  const known = Object.fromEntries([...text.matchAll(/\|[^\n]*`([a-z0-9_]+)`\s*\|\s*`([a-f0-9-]{36})`/g)].map(m => [m[1], m[2]]))
  const expected = [...text.matchAll(/```json\s*([\s\S]*?)```/g)].map(m => JSON.parse(m[1]))
  assert.equal(expected.length, 5)
  assert.deepEqual(originalProjection.projections.map(p => p.expected), expected.slice(2, 4))
  const mapping = [['mod_c1', 'mod_c1'], ['question_c1', 'ques_c1'], ['question_c2', 'ques_c2']]
    .map(([candidateAlias, sourceAlias]) => {
      assert.ok(known[sourceAlias] && originalProjection.aliases[candidateAlias], 'Missing full source UUID')
      return { candidateAlias, sourceAlias, previousUuid: originalProjection.aliases[candidateAlias], uuid: known[sourceAlias] }
    })
  const replacements = new Map(mapping.map(m => [m.previousUuid, m.uuid]))
  const changedFields = []
  function replace(value, pointer = '') {
    if (typeof value === 'string' && replacements.has(value)) {
      const changed = replacements.get(value)
      if (value !== changed) changedFields.push({ pointer, before: value, after: changed })
      return changed
    }
    if (Array.isArray(value)) return value.map((item, i) => replace(item, pointer + '/' + i))
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
      .map(([key, item]) => [key, replace(item, pointer + '/' + pointerPart(key))]))
    return value
  }
  const raw = replace(originalRaw)
  assert.equal(raw.independentFromImplementation, false)
  assert.equal(raw.asOf, '2026-11-18T14:00:00.000Z')
  assert.deepEqual(raw.tables.watch_sessions, originalRaw.tables.watch_sessions)
  assert.deepEqual(raw.tables.submissions, originalRaw.tables.submissions)
  const moduleIds = new Set(raw.tables.modules.map(row => row.id))
  const questionIds = new Set(raw.tables.questions.map(row => row.id))
  assert.ok(raw.tables.lessons.every(row => moduleIds.has(row.module_id)))
  assert.ok(raw.tables.answers.every(row => questionIds.has(row.question_id)))
  assert.equal(raw.tables.modules[0].id, known.mod_c1)
  assert.equal(raw.tables.questions[0].id, known.ques_c1)
  assert.equal(raw.tables.questions[1].id, known.ques_c2)
  const rawBytes = jsonBytes(raw)
  const source = { sha: mappingCommit, path: 'docs/sprint7-ground-truth.md',
    originalDocumentSha256: digest(documentBytes), documentSha256: digest(document), eolBeforeParseAndHash: 'LF',
    conversion: 'CANDIDATE_MAPPING_PREPARATION_PENDING_LINH_RAW_REVIEW' }
  const projection = structuredClone(originalProjection)
  projection.previousSource = originalProjection.source
  projection.source = source
  projection.rawInputSha256 = digest(rawBytes)
  for (const m of mapping) projection.aliases[m.candidateAlias] = m.uuid
  projection.assumptions.push('Module C and question UUIDs now match the full aliases in f81fb53. Other historical candidate rows and tracking assumptions are unchanged.',
    'This is a new candidate input for peer review, not a new API/DB/UI result or an official acceptance input.')
  const manifest = { kind: 'CANDIDATE_C_MAPPING_PREPARATION', status: 'PREPARED_NOT_EXECUTED', officialPass: 0,
    checkoutSha: git('rev-parse', 'HEAD').toString('utf8').trim(), source,
    previous: { commit: previousCommit, rawPath: historical + 'raw.json', rawInputSha256: digest(originalRawBytes) },
    packs: [{ pack: 'C', rawInputSha256: digest(rawBytes), asOf: raw.asOf }], mapping, changedFields,
    unchanged: { expectedPayloads: 2, watchRows: raw.tables.watch_sessions.length,
      submissionRows: raw.tables.submissions.length, allBusinessValuesAndClock: true },
    pending: ['Linh confirms raw/hash/UUID mapping and each tracking_started_at.',
      'Quan hands over official API/DB results and read-only view bound to the same hash/clock.',
      'Selected options are absent; no grading all-or-nothing acceptance.'],
    runnerSha256: digest(fs.readFileSync(__filename)) }
  fs.mkdirSync(path.join(output, 'C'), { recursive: true })
  fs.writeFileSync(path.join(output, 'C/raw.json'), rawBytes, { flag: 'wx' })
  fs.writeFileSync(path.join(output, 'C/projection.json'), jsonBytes(projection), { flag: 'wx' })
  fs.writeFileSync(path.join(output, 'manifest.json'), jsonBytes(manifest), { flag: 'wx' })
  return manifest
}

if (require.main === module) {
  assert.equal(process.argv.length, 3, 'Usage: node prepare-c-mapping.cjs NEW_ABSOLUTE_OUTPUT')
  console.log(JSON.stringify(prepare(path.resolve(process.argv[2])), null, 2))
}
module.exports = { prepare }
