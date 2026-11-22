const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { prepare, progressMatrix } = require('./prepare-main-cd.cjs')
const { validateInput } = require('../../../scripts/lib/sprint7-official-input.cjs')
const root = path.resolve(__dirname, '../../..')
const source = execFileSync('git', ['show', 'b3173bb:docs/sprint7-ground-truth.md'], { cwd: root, encoding: 'utf8' })

test('D source preserves the two absent rows rather than seeding zero progress', () => {
  const rows = progressMatrix(source)
  assert.equal(rows.filter(r => r.exists).length, 10)
  assert.deepEqual(rows.filter(r => !r.exists).map(r => [r.student, r.lesson]), [['std_d4', 'les_d_v1'], ['std_d5', 'les_d_q1']])
  assert.equal(rows.find(r => r.student === 'std_d2' && r.lesson === 'les_d_v1').percent, 95)
})

test('incomplete or duplicate source combinations cannot silently become a complete D dataset', () => {
  assert.throws(() => progressMatrix(source.replace(/^\| `std_d6` \| `les_d_q1`[^\n]*$/m, '')))
  assert.throws(() => progressMatrix(source.replace('| `std_d6` | `les_d_q1`', '| `std_d5` | `les_d_q1`')))
})

test('merged preparation binds both clocks, removes D omission and keeps inputs candidate-only', () => {
  const cache = path.join(root, 'frontend/node_modules/.cache')
  fs.mkdirSync(cache, { recursive: true })
  const out = path.join(fs.mkdtempSync(path.join(cache, 's7-cd-test-')), 'input')
  const m = prepare(out)
  assert.equal(m.packs[0].rawInputSha256, 'fe0447ff52fb74009f878d6dfeb5b5bbe495fc988e9fafa697593ec4af85b9ef')
  assert.equal(m.packs[0].asOf, '2026-11-18T14:00:00.000Z')
  assert.equal(m.packs[1].asOf, '2026-11-18T12:00:00.000Z')
  for (const pack of ['C', 'D']) {
    const b = fs.readFileSync(path.join(out, pack, 'raw.json')), raw = JSON.parse(b)
    validateInput(raw, b, null, { technical: true, productSha: m.checkoutSha })
    assert.throws(() => validateInput(raw, b, null, { technical: false, productSha: m.checkoutSha }))
  }
  const d = JSON.parse(fs.readFileSync(path.join(out, 'D/raw.json')))
  const p = JSON.parse(fs.readFileSync(path.join(out, 'D/projection.json')))
  assert.equal(d.tables.lessons.filter(l => l.required).length, 2)
  assert.equal(d.tables.lesson_progress.length, 10)
  assert.equal(p.projections[0].omitted, undefined)
  const expected = p.projections[0].expected
  const requiredIds = new Set(d.tables.lessons.filter(row => row.required).map(row => row.id))
  const activeIds = d.tables.enrollments.filter(row => row.status === 'active').map(row => row.student_id)
  assert.deepEqual(activeIds, expected.items.map(row => row.studentId))
  for (const student of expected.items) {
    const completed = d.tables.lesson_progress.filter(row => row.student_id === student.studentId && requiredIds.has(row.lesson_id) && row.completed).length
    assert.deepEqual({ requiredLessons: requiredIds.size, completedLessons: completed,
      percent: completed / requiredIds.size * 100, completed: completed === requiredIds.size }, student.metrics.courseProgress)
  }
  for (const [student, lesson] of [['std_d4', 'les_d_v1'], ['std_d5', 'les_d_q1']]) {
    assert.equal(d.tables.lesson_progress.some(row => row.student_id === p.aliases[student] && row.lesson_id === p.aliases[lesson]), false)
  }
  assert.equal(m.officialPass, 0)
  assert.throws(() => prepare(out), /new absolute/)
})
