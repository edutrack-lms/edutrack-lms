// A new candidate run; the original adapter and 19 November evidence remain reproducible.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const { convert } = require('./linh-document-adapter.cjs')

const root = path.resolve(__dirname, '../../..')
const sourceSha = 'f81fb53a6a8fcaa39a0f3e89d96c312f9d4c244b'
const patchSha256 = '034c19b64d8b728dcada6bbb469158ab0f50ccfe841dded1b49cca185fc5f169'
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const json = file => JSON.parse(fs.readFileSync(file))
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 })
const payloads = bytes => [...bytes.toString('utf8').matchAll(/```json\s*([\s\S]*?)```/g)].map(m => JSON.parse(m[1]))

function align(output, patchFile) {
  const patch = fs.readFileSync(patchFile)
  assert.equal(hash(patch), patchSha256, 'Use the exact patch handed over by Quan')
  const prefix = path.relative(root, output)
  assert.ok(prefix && !prefix.startsWith('..') && !path.isAbsolute(prefix), 'Output must be a new directory inside this checkout')
  const manifest = convert(output)
  const originalSource = manifest.source
  const sourceDir = path.join(output, 'aligned-source')
  const documents = ['docs/sprint7-contract.md', 'docs/openapi-spec.yaml', 'docs/sprint7-ground-truth.md']
  const changes = []
  for (const file of documents) {
    const ref = file.endsWith('ground-truth.md') ? sourceSha : '436f8ba89affc68e9e632ee5103d035c1aac71a8'
    const bytes = execFileSync('git', ['show', ref + ':' + file], { cwd: root })
    fs.mkdirSync(path.dirname(path.join(sourceDir, file)), { recursive: true })
    fs.writeFileSync(path.join(sourceDir, file), bytes, { mode: 0o600 })
    changes.push({ path: file, baseSha: ref, beforeSha256: hash(bytes) })
  }
  const savedPatch = path.join(output, 'timestamp-alignment.patch')
  fs.writeFileSync(savedPatch, patch, { mode: 0o600 })
  const directory = path.relative(root, sourceDir).replaceAll('\\', '/')
  execFileSync('git', ['apply', '--check', '--directory=' + directory, savedPatch], { cwd: root })
  execFileSync('git', ['apply', '--directory=' + directory, savedPatch], { cwd: root })
  for (const change of changes) change.afterSha256 = hash(fs.readFileSync(path.join(sourceDir, change.path)))
  const document = fs.readFileSync(path.join(sourceDir, 'docs/sprint7-ground-truth.md'))
  const before = payloads(execFileSync('git', ['show', sourceSha + ':docs/sprint7-ground-truth.md'], { cwd: root }))
  assert.deepEqual(before, payloads(fs.readFileSync(path.join(output, 'source.md'))), 'Linh changed business expectations: review before proceeding')
  const expected = payloads(document)
  const expectedChange = structuredClone(before)
  for (const item of expectedChange[4].items) {
    for (const [object, key] of [[item, 'enrolledAt'], [item.metrics, 'lastActivityAt']]) {
      assert.match(object[key], /\.000Z$/)
      object[key] = object[key].replace(/\.000Z$/, '.000000Z')
    }
  }
  assert.deepEqual(expected, expectedChange, 'The patch must change exactly ten expected timestamp literals')
  assert.equal(expected[4].items.length, 5)
  const known = Object.fromEntries([...document.toString('utf8').matchAll(/\|[^\n]*`([a-z0-9_]+)`\s*\|\s*`([a-f0-9-]{36})`/g)].map(m => [m[1], m[2]]))
  const source = { sha: sourceSha, path: 'docs/sprint7-ground-truth.md', documentSha256: hash(document),
    patchSha256, patchStatus: 'QUAN_PROPOSED_PENDING_LINH_REVIEW', documents: changes,
    conversion: 'CANDIDATE_REQUIRES_LINH_RAW_REVIEW' }
  const abDir = path.join(output, 'AB'), abRaw = json(path.join(abDir, 'raw.json')), ab = json(path.join(abDir, 'projection.json'))
  const renames = { les_a1_video: 'les_a1_v1', les_a1_quiz: 'les_a1_q1', les_a2_video: 'les_a2_v2',
    les_b1_video: 'les_b1_v1', les_b1_quiz: 'les_b1_q1', les_b2_video: 'les_b2_v2',
    les_b3_quiz: 'les_b3_q2', les_b3_quiz3: 'les_b2_q3' }
  const replacements = new Map()
  for (const [oldAlias, newAlias] of Object.entries(renames)) {
    assert.ok(known[newAlias], 'Missing full UUID for ' + newAlias)
    replacements.set(ab.aliases[oldAlias], known[newAlias])
    delete ab.aliases[oldAlias]
    ab.aliases[newAlias] = known[newAlias]
  }
  function replace(value) {
    if (typeof value === 'string') return replacements.get(value) || value
    if (Array.isArray(value)) return value.map(replace)
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, replace(v)]))
    return value
  }
  const alignedRaw = replace(abRaw)
  const quiz3Lesson = alignedRaw.tables.lessons.find(l => l.id === known.les_b2_q3)
  assert.ok(quiz3Lesson)
  quiz3Lesson.module_id = ab.aliases.mod_b2
  assert.equal(quiz3Lesson.required, false)
  assert.deepEqual(['mod_b1', 'mod_b2', 'mod_b3'].map(alias => alignedRaw.tables.lessons.filter(l => l.module_id === ab.aliases[alias] && l.required).length), [2, 0, 1])
  write(path.join(abDir, 'raw.json'), alignedRaw)
  ab.source = source
  ab.assumptions = ab.assumptions.filter(text => !text.startsWith('Quiz 3 placement is missing.'))
  ab.assumptions = ab.assumptions.map(text => text.startsWith('The 59.995 raw-grade scenario')
    ? 'Linh now supplies the 11999/20000 versus 12000/20000 calculation. Concrete questions, selected options and grading attempts are still absent; this run checks the ten histogram pairs only.' : text)
  ab.assumptions.push('Quiz 3 is optional in Module B2, using the lesson UUID and structure published by Linh at f81fb53.',
    'Remaining abbreviated quiz/student identifiers retain the historical candidate UUIDs; no new independent raw approval is assumed.')
  ab.rawInputSha256 = hash(fs.readFileSync(path.join(abDir, 'raw.json')))
  ab.projections.forEach((p, i) => { p.expected = expected[i] })
  write(path.join(abDir, 'projection.json'), ab)
  const dFile = path.join(output, 'D/projection.json'), d = json(dFile)
  d.source = source
  d.projections[0].expected = expected[4]
  d.assumptions = d.assumptions.filter(text => !text.startsWith('D required-lesson structure and completed progress rows are missing.'))
  d.assumptions.push('Raw is unchanged from the historical candidate. Linh now lists two required lessons, but completion rows and full Quiz D2 mapping remain absent; courseProgress stays pending.')
  write(dFile, d)
  manifest.source = source
  manifest.originalSource = originalSource
  manifest.selectedPacks = ['AB', 'D']
  manifest.reusedPack = { pack: 'C', source: originalSource,
    evidence: 'docs/evidence/sprint7-an-ground-truth-20261119/comparison.json', reason: 'No source raw/expected or product change within this candidate scope' }
  for (const pack of manifest.packs) {
    const projection = json(path.join(output, pack.pack, 'projection.json'))
    pack.source = projection.source
    pack.rawInputSha256 = projection.rawInputSha256
    pack.assumptions = projection.assumptions
  }
  write(path.join(output, 'manifest.json'), manifest)
  return manifest
}

if (require.main === module) {
  assert.equal(process.argv.length, 4, 'Usage: node aligned-intake.cjs NEW_ABSOLUTE_OUTPUT QUAN_PATCH')
  console.log(JSON.stringify(align(path.resolve(process.argv[2]), path.resolve(process.argv[3])), null, 2))
}
module.exports = { align }
