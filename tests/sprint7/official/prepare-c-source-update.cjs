// Align a new candidate with Linh's updated source; never overwrite a previous run.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')

const root = path.resolve(__dirname, '../../..')
const previousCommit = '756eea67d3c0bc901512b33a92a84771cf26baa5'
const sourceCommit = 'd476741123bb0ab548bdf5bde10a83cbdd96a517'
const previousDirectory = 'docs/evidence/sprint7-an-official-ui-prep-20261120/'
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const git = (...args) => execFileSync('git', args, { cwd: root })
const blob = (commit, file) => git('show', commit + ':' + file)
const jsonBytes = value => Buffer.from(JSON.stringify(value, null, 2) + '\n')

function parseTrackingRows(text) {
  const section = text.match(/#### 5\.1\.1[^\n]*\n([\s\S]*?)(?=### 5\.2)/)
  assert.ok(section, 'Missing C watch_sessions source table')
  const rows = section[1].split('\n').filter(line => /^\|\s*`watch_c/.test(line)).map(line => {
    const cells = line.split('|').slice(1, -1).map(cell => cell.trim())
    assert.equal(cells.length, 7, 'Unexpected C watch row shape')
    const unquote = cell => { assert.match(cell, /^`[^`]+`$/); return cell.slice(1, -1) }
    const alias = unquote(cells[0]), studentAlias = unquote(cells[1]), trackingStartedAt = unquote(cells[2])
    assert.match(alias, /^watch_c[0-6]$/)
    assert.match(studentAlias, /^std_c[1-5]$/)
    assert.match(trackingStartedAt, /^2026-11-18T\d\d:\d\d:\d\d\.\d{3}Z$/)
    assert.equal(new Date(trackingStartedAt).toISOString(), trackingStartedAt, 'Invalid source clock')
    assert.ok(/^\d+$/.test(cells[3]) && /^\d+$/.test(cells[4]), 'Invalid source counter/position')
    return { alias, studentAlias, trackingStartedAt, watchSeconds: Number(cells[3]), maxPosition: Number(cells[4]) }
  })
  assert.equal(rows.length, 7, 'Source must specify exactly seven watch sessions')
  assert.deepEqual(rows.map(row => row.alias).sort(), Array.from({ length: 7 }, (_, i) => 'watch_c' + i), 'Duplicate/missing watch alias')
  return rows
}

function alignTracking(raw, aliases, rows, changes) {
  assert.equal(raw.tables.watch_sessions.length, 7)
  for (const row of rows) {
    const matches = raw.tables.watch_sessions.map((session, index) => ({ session, index })).filter(x => x.session.id === aliases[row.alias])
    assert.equal(matches.length, 1, 'Unknown/duplicate candidate watch session')
    const { session, index } = matches[0]
    assert.equal(session.student_id, aliases[row.studentAlias], 'Source student does not match session')
    assert.equal(session.session_watch_seconds, row.watchSeconds, 'Source counter changed: review expected')
    assert.equal(session.max_position, row.maxPosition, 'Source position changed: review expected')
    assert.ok(Date.parse(row.trackingStartedAt) <= Date.parse(raw.asOf), 'Tracking is after the fixed clock')
    changes.push({ pointer: '/tables/watch_sessions/' + index + '/tracking_started_at',
      before: session.tracking_started_at, after: row.trackingStartedAt, sourceAlias: row.alias })
    session.tracking_started_at = row.trackingStartedAt
  }
}

function prepare(output) {
  assert.ok(path.isAbsolute(output) && !fs.existsSync(output), 'Choose a new absolute output directory')
  const previousRawBytes = blob(previousCommit, previousDirectory + 'C/raw.json')
  const previousRaw = JSON.parse(previousRawBytes)
  const projection = JSON.parse(blob(previousCommit, previousDirectory + 'C/projection.json'))
  assert.equal(hash(previousRawBytes), projection.rawInputSha256)
  assert.equal(projection.rawInputSha256, '927d4328f716aba25f3f9c171703575c08380b71ab0aec97ee6f7eb4e775b71d')
  const sourceBytes = blob(sourceCommit, 'docs/sprint7-ground-truth.md')
  const document = Buffer.from(sourceBytes.toString('utf8').replaceAll('\r\n', '\n'))
  assert.equal(document.includes(13), false, 'Unexpected bare CR in source')
  const text = document.toString('utf8')
  const known = Object.fromEntries([...text.matchAll(/\|[^\n]*`([a-z0-9_]+)`\s*\|\s*`([a-f0-9-]{36})`/g)].map(m => [m[1], m[2]]))
  const expected = [...text.matchAll(/```json\s*([\s\S]*?)```/g)].map(m => JSON.parse(m[1]))
  assert.equal(expected.length, 5)
  assert.deepEqual(projection.projections.map(p => p.expected), expected.slice(2, 4))
  const raw = structuredClone(previousRaw), changes = []
  assert.equal(raw.tables.modules[0].id, known.mod_c1, 'Keep the previously aligned Module C')
  assert.equal(projection.aliases.question_c2, known.ques_c2, 'Unexpected question 2 change')
  assert.equal(known.ques_c1, 'cbd91926-dc90-42fb-8d3a-89e1f580e1a6')
  const oldQuestion = projection.aliases.question_c1
  const questions = raw.tables.questions.map((question, index) => ({ question, index })).filter(x => x.question.id === oldQuestion)
  assert.equal(questions.length, 1)
  const { question, index } = questions[0]
  changes.push({ pointer: '/tables/questions/' + index + '/id', before: oldQuestion, after: known.ques_c1 })
  question.id = known.ques_c1
  for (const [i, answer] of raw.tables.answers.entries()) if (answer.question_id === oldQuestion) {
    changes.push({ pointer: '/tables/answers/' + i + '/question_id', before: oldQuestion, after: known.ques_c1 })
    answer.question_id = known.ques_c1
  }
  assert.equal(changes.length, 5, 'Question 1 must update the ID and four answer FKs')
  const trackingRows = parseTrackingRows(text)
  alignTracking(raw, projection.aliases, trackingRows, changes)
  assert.equal(changes.length, 12)
  assert.equal(raw.independentFromImplementation, false)
  assert.equal(raw.asOf, '2026-11-18T14:00:00.000Z')
  const questionIds = new Set(raw.tables.questions.map(q => q.id))
  assert.ok(raw.tables.answers.every(answer => questionIds.has(answer.question_id)))
  const reversed = structuredClone(raw)
  for (const change of changes) {
    const keys = change.pointer.slice(1).split('/')
    const last = keys.pop()
    const object = keys.reduce((value, key) => value[key], reversed)
    assert.equal(object[last], change.after)
    object[last] = change.before
  }
  assert.deepEqual(reversed, previousRaw, 'Only the twelve declared source fields may change')
  const rawBytes = jsonBytes(raw)
  const source = { sha: sourceCommit, path: 'docs/sprint7-ground-truth.md', originalDocumentSha256: hash(sourceBytes),
    documentSha256: hash(document), publishedArtifactPath: 'source.md', publishedArtifactSha256: hash(document),
    eolBeforeParseAndHash: 'LF', conversion: 'CANDIDATE_SOURCE_ALIGNED_PENDING_OFFICIAL_INTAKE' }
  projection.previousSource = projection.source
  projection.source = source
  projection.rawInputSha256 = hash(rawBytes)
  projection.aliases.question_c1 = known.ques_c1
  projection.assumptions = projection.assumptions.filter(item => !item.startsWith('The source gives no tracking_started_at') && !item.startsWith('Module C and question UUIDs now match'))
  projection.assumptions.push('Module C stays aligned; Question 1 UUID/FKs and seven tracking_started_at literals come from d476741.',
    'Other synthetic/default fields, including started_at, are unchanged; no start timestamp was inferred from tracking_started_at.')
  const manifest = { kind: 'CANDIDATE_C_SOURCE_UPDATE', status: 'PREPARED_NOT_EXECUTED', officialPass: 0,
    checkoutSha: git('rev-parse', 'HEAD').toString('utf8').trim(), source,
    previous: { commit: previousCommit, rawPath: previousDirectory + 'C/raw.json', rawInputSha256: hash(previousRawBytes) },
    packs: [{ pack: 'C', rawInputSha256: hash(rawBytes), asOf: raw.asOf }], changedFields: changes, trackingRows,
    unchanged: { moduleC: known.mod_c1, expectedPayloads: 2, allOtherRawFields: true, clock: raw.asOf },
    resolvedSourceInputs: ['Question 1 UUID and four answer FKs', 'Seven explicit tracking_started_at values'],
    pending: ['Quan official API/DB handoff and UI comparison bound to the same raw hash/clock.',
      'D source progress is now available, but the historical 20 API/5 UI pending checks need a new official run.',
      'Selected options are absent; grading all-or-nothing is not covered.'],
    newApiDbUiRuns: 0, runnerSha256: hash(fs.readFileSync(__filename)) }
  fs.mkdirSync(path.join(output, 'C'), { recursive: true })
  for (const [file, bytes] of [['C/raw.json', rawBytes], ['C/projection.json', jsonBytes(projection)],
    ['manifest.json', jsonBytes(manifest)], ['source.md', document]]) fs.writeFileSync(path.join(output, file), bytes, { flag: 'wx' })
  return manifest
}

if (require.main === module) {
  assert.equal(process.argv.length, 3, 'Usage: node prepare-c-source-update.cjs NEW_ABSOLUTE_OUTPUT')
  console.log(JSON.stringify(prepare(path.resolve(process.argv[2])), null, 2))
}
module.exports = { prepare, parseTrackingRows, alignTracking }
