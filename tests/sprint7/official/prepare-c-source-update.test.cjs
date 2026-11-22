const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { prepare, parseTrackingRows, alignTracking } = require('./prepare-c-source-update.cjs')
const { validateInput } = require('../../../scripts/lib/sprint7-official-input.cjs')

const root = path.resolve(__dirname, '../../..')
const source = execFileSync('git', ['show', 'd476741123bb0ab548bdf5bde10a83cbdd96a517:docs/sprint7-ground-truth.md'], { cwd: root, encoding: 'utf8' })
const previousPath = 'docs/evidence/sprint7-an-official-ui-prep-20261120/C/'
const previousCommit = '756eea67d3c0bc901512b33a92a84771cf26baa5'
const readPrevious = file => JSON.parse(execFileSync('git', ['show', previousCommit + ':' + previousPath + file], { cwd: root }))

test('real source preserves the zero-counter session and explicit dropped-student tracking', () => {
  const rows = parseTrackingRows(source)
  assert.equal(rows.length, 7)
  assert.deepEqual(rows.find(row => row.alias === 'watch_c5'), { alias: 'watch_c5', studentAlias: 'std_c4',
    trackingStartedAt: '2026-11-18T13:55:00.000Z', watchSeconds: 0, maxPosition: 0 })
  assert.equal(rows.find(row => row.alias === 'watch_c6').studentAlias, 'std_c5')
})

test('missing session cannot fall back to an assumed tracking timestamp', () => {
  assert.throws(() => parseTrackingRows(source.replace(/^\|\s*`watch_c6`[^\n]*$/m, '')), /exactly seven/)
})

test('duplicate source alias cannot bind two timestamps to the same candidate session', () => {
  assert.throws(() => parseTrackingRows(source.replace('`watch_c6`', '`watch_c5`')), /Duplicate\/missing/)
})

test('source timestamps remain strict literals, without normalizing missing fractional seconds', () => {
  assert.throws(() => parseTrackingRows(source.replace('2026-11-18T13:00:00.000Z', '2026-11-18T13:00:00Z')), { code: 'ERR_ASSERTION' })
})

test('student/counter/position discrepancies require review instead of silently changing business inputs', () => {
  const projection = readPrevious('projection.json')
  for (const [key, value, expectedError] of [
    ['studentAlias', 'std_c2', /student does not match/],
    ['watchSeconds', 101, /counter changed/],
    ['maxPosition', 31, /position changed/],
  ]) {
    const rows = parseTrackingRows(source)
    rows[0][key] = value
    assert.throws(() => alignTracking(readPrevious('raw.json'), projection.aliases, rows, []), expectedError)
  }
})

test('source update changes only twelve declared fields and stays a non-official input', () => {
  const cache = path.join(root, 'frontend/node_modules/.cache')
  fs.mkdirSync(cache, { recursive: true })
  const output = path.join(fs.mkdtempSync(path.join(cache, 's7-c-source-test-')), 'candidate')
  const manifest = prepare(output)
  assert.equal(manifest.packs[0].rawInputSha256, 'fe0447ff52fb74009f878d6dfeb5b5bbe495fc988e9fafa697593ec4af85b9ef')
  assert.equal(manifest.changedFields.length, 12)
  const rawBytes = fs.readFileSync(path.join(output, 'C/raw.json')), raw = JSON.parse(rawBytes)
  validateInput(raw, rawBytes, null, { technical: true, productSha: manifest.checkoutSha })
  assert.throws(() => validateInput(raw, rawBytes, null, { technical: false, productSha: manifest.checkoutSha }), /OFFICIAL_INPUT_INVALID/)
  assert.deepEqual(raw.tables.modules, readPrevious('raw.json').tables.modules)
  assert.equal(manifest.officialPass, 0)
  assert.equal(manifest.newApiDbUiRuns, 0)
  assert.throws(() => prepare(output), /new absolute output/)
})

test('new source/raw/projection are deterministic and use LF before document parsing/hashing', () => {
  const cache = path.join(root, 'frontend/node_modules/.cache')
  fs.mkdirSync(cache, { recursive: true })
  const parent = fs.mkdtempSync(path.join(cache, 's7-c-source-repeat-'))
  prepare(path.join(parent, 'first'))
  prepare(path.join(parent, 'second'))
  for (const file of ['source.md', 'C/raw.json', 'C/projection.json', 'manifest.json']) {
    const first = fs.readFileSync(path.join(parent, 'first', file))
    assert.deepEqual(first, fs.readFileSync(path.join(parent, 'second', file)))
    assert.equal(first.includes(13), false)
  }
})
