// Candidate input preparation only. Official API/DB execution belongs to Quan.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const root = path.resolve(__dirname, '../../..')
const sourceSha = 'b3173bbb8a45d72801d581851742b26e8f87049e'
const cSha = 'a49e8e1baae213782967f573a8d2782ccb96b181'
const hash = b => createHash('sha256').update(b).digest('hex')
const blob = (sha, file) => execFileSync('git', ['show', sha + ':' + file], { cwd: root })
const bytes = value => Buffer.from(JSON.stringify(value, null, 2) + '\n')
const load = (sha, file) => JSON.parse(blob(sha, file))

function progressMatrix(text) {
  const section = text.match(/#### 6\.2\.1[^\n]*\n([\s\S]*?)(?=#### )/)
  assert.ok(section, 'D progress source missing')
  const rows = section[1].split('\n').filter(line => /^\|\s*`std_d/.test(line)).map(line => {
    const c = line.split('|').slice(1, -1).map(s => s.trim())
    assert.equal(c.length, 8)
    const student = c[0].match(/^`(std_d[1-6])`$/)?.[1]
    const lesson = c[1].match(/^`(les_d_[vq]1)`/)?.[1]
    assert.ok(student && lesson)
    const exists = c[2] === 'Có'
    assert.ok(exists || c[2] === '**Không**')
    if (!exists) {
      assert.deepEqual(c.slice(3, 6), ['-', '-', '-'])
      assert.ok(c[6].startsWith('`NULL`'))
      return { student, lesson, exists: false }
    }
    assert.match(c[3], /^`(?:true|false)`$/)
    assert.match(c[4], /^\d+\.\d{2}$/)
    assert.match(c[5], /^\d+$/)
    assert.match(c[6], /^`\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z`$/)
    return { student, lesson, exists: true, completed: c[3] === '`true`', percent: Number(c[4]),
      last_position: Number(c[5]), updated_at: c[6].slice(1, -1) }
  })
  assert.equal(rows.length, 12)
  assert.equal(new Set(rows.map(r => r.student + '/' + r.lesson)).size, 12)
  assert.deepEqual(rows.filter(r => !r.exists).map(r => r.student + '/' + r.lesson).sort(),
    ['std_d4/les_d_v1', 'std_d5/les_d_q1'])
  return rows
}

function prepare(output) {
  assert.ok(path.isAbsolute(output) && !fs.existsSync(output), 'Choose a new absolute output')
  const original = blob(sourceSha, 'docs/sprint7-ground-truth.md')
  const document = Buffer.from(original.toString('utf8').replaceAll('\r\n', '\n'))
  assert.equal(document.includes(13), false)
  const text = document.toString('utf8')
  const expected = [...text.matchAll(/```json\s*([\s\S]*?)```/g)].map(m => JSON.parse(m[1]))
  assert.equal(expected.length, 5)
  const known = Object.fromEntries([...text.matchAll(/\|[^\n]*`([a-z0-9_]+)`\s*\|\s*`([a-f0-9-]{36})`/g)].map(m => [m[1], m[2]]))
  const source = { sha: sourceSha, path: 'docs/sprint7-ground-truth.md', originalDocumentSha256: hash(original),
    documentSha256: hash(document), publishedArtifactPath: 'source.md', publishedArtifactSha256: hash(document), eol: 'LF' }
  const cPath = 'docs/evidence/sprint7-an-c-source-update-20261122/'
  const cRaw = blob(cSha, cPath + 'C/raw.json'), cProjection = load(cSha, cPath + 'C/projection.json')
  assert.equal(hash(cRaw), 'fe0447ff52fb74009f878d6dfeb5b5bbe495fc988e9fafa697593ec4af85b9ef')
  assert.deepEqual(cProjection.projections.map(p => p.expected), expected.slice(2, 4))
  cProjection.previousSource = cProjection.source
  cProjection.source = source
  const dPath = 'docs/evidence/sprint7-an-alignment-20261120/'
  const dRaw = load(sourceSha, dPath + 'D/raw.json'), dProjection = load(sourceSha, dPath + 'D/projection.json')
  const beforeD = structuredClone(dRaw)
  const aliases = dProjection.aliases
  for (const [name, oldName] of [['les_d_v1', 'les_d_video'], ['les_d_q1', 'les_d_quiz1'], ['les_d_q2', 'les_d_quiz2']]) {
    assert.equal(known[name], aliases[oldName]); aliases[name] = known[name]
  }
  assert.equal(known.mod_d1, aliases.mod_d1)
  for (const lesson of dRaw.tables.lessons) lesson.required = lesson.id !== known.les_d_q2
  assert.equal(dRaw.tables.lessons.filter(l => l.required).length, 2)
  const matrix = progressMatrix(text), generatedRowAliases = []
  dRaw.tables.lesson_progress = matrix.filter(r => r.exists).map(r => {
    const alias = 'progress_' + r.student + '_' + r.lesson
    const previousId = beforeD.tables.lesson_progress.find(p => p.student_id === aliases[r.student] && p.lesson_id === known[r.lesson])?.id
    const hex = hash('an-s7-main-progress:' + alias).slice(0, 32).split('')
    hex[12] = '4'; hex[16] = '8'
    const id = previousId || [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].map(x => x.join('')).join('-')
    aliases[alias] = id
    if (!previousId) generatedRowAliases.push({ alias, uuid: id })
    return { id, student_id: aliases[r.student], lesson_id: known[r.lesson], percent: r.percent,
      completed: r.completed, updated_at: r.updated_at, last_position: r.last_position }
  })
  assert.equal(dRaw.tables.lesson_progress.length, 10)
  const reversed = structuredClone(dRaw)
  reversed.tables.lessons = beforeD.tables.lessons
  reversed.tables.lesson_progress = beforeD.tables.lesson_progress
  assert.deepEqual(reversed, beforeD, 'Only required flags and source progress rows may change')
  assert.deepEqual(dProjection.projections[0].expected, expected[4])
  dProjection.previousSource = dProjection.source
  dProjection.source = source
  dProjection.rawInputSha256 = hash(bytes(dRaw))
  dProjection.projections[0].expected = expected[4]
  delete dProjection.projections[0].omitted
  delete dProjection.projections[0].omissionReason
  dProjection.assumptions = ['Synthetic/default metadata outside the supplied D matrix are retained.',
    'Progress UUIDs missing from prose use explicit candidate aliases. Quan must confirm the final raw hash.',
    'Source has twelve student/lesson combinations, ten existing rows and two explicit absent rows.',
    'Progress comparisons are ready for a new run; historical SKIP checks remain unchanged, officialPass=0.']
  const manifest = { kind: 'MERGED_SOURCE_CD_CANDIDATE_INTAKE', status: 'PREPARED_NOT_EXECUTED', officialPass: 0,
    checkoutSha: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(), source,
    packs: [{ pack: 'C', rawInputSha256: hash(cRaw), asOf: JSON.parse(cRaw).asOf, rawBytesReusedFrom: cSha },
      { pack: 'D', rawInputSha256: hash(bytes(dRaw)), asOf: dRaw.asOf }],
    dMatrix: matrix, generatedRowAliases, sourceProgressRows: 10, absentProgressRows: 2,
    dProgressAssertions: { apiFields: 20, uiRows: 5, status: 'READY_NOT_EXECUTED' },
    pending: ['Quan official API/DB + read-only UI view with final raw hash, clock, expected source and runtime SHA.',
      'C covers awarded_points aggregates only; option-level grading is excluded.'], runnerSha256: hash(fs.readFileSync(__filename)) }
  fs.mkdirSync(path.join(output, 'C'), { recursive: true }); fs.mkdirSync(path.join(output, 'D'))
  for (const [file, data] of [['C/raw.json', cRaw], ['C/projection.json', bytes(cProjection)],
    ['D/raw.json', bytes(dRaw)], ['D/projection.json', bytes(dProjection)], ['source.md', document], ['manifest.json', bytes(manifest)]]) {
    fs.writeFileSync(path.join(output, file), data, { flag: 'wx' })
  }
  return manifest
}
if (require.main === module) console.log(JSON.stringify(prepare(path.resolve(process.argv[2])), null, 2))
module.exports = { prepare, progressMatrix }
