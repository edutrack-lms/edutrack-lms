// Real browser + local read-only API, exact #168 files. Not a peer/official-pass promotion.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const { createRequire } = require('node:module')
const { pathToFileURL } = require('node:url')
const { isDeepStrictEqual } = require('node:util')
const root = path.resolve(__dirname, '../../..')
const runtimeSha = '7a27daa6b7ca6c1b5bfce26efc7b0c5ea8c37c86'
const canonicalRelative = 'sprint7-quan-closeout-followup-20261124/canonical-inputs.json'
const canonicalHash = 'b104bec1b5cf7f753f5342d182e725887bbeb364f31d8c06aa47cf1c68e4d275'
const hash = b => createHash('sha256').update(b).digest('hex')
const metric = (v, suffix = '') => v === null ? 'Chưa có dữ liệu' : v + suffix

function bindPack(canonical, key, rawBytes, expectedBytes) {
  const pack = canonical.packs.find(p => p.key === key)
  assert.ok(pack)
  assert.equal(hash(rawBytes), pack.rawSha256, 'CANONICAL_RAW_BYTES_CHANGED')
  assert.equal(hash(expectedBytes), pack.expectedSha256, 'CANONICAL_EXPECTED_BYTES_CHANGED')
  const raw = JSON.parse(rawBytes), expected = JSON.parse(expectedBytes)
  assert.equal(raw.asOf, pack.asOf, 'RAW_CLOCK_MISMATCH')
  assert.equal(expected.asOf, pack.asOf, 'EXPECTED_CLOCK_MISMATCH')
  assert.equal(expected.rawInputSha256, pack.rawSha256, 'EXPECTED_RAW_BINDING_MISMATCH')
  assert.equal(expected.kind, 'INDEPENDENT_SPRINT7_EXPECTED')
  assert.equal(raw.independentFromImplementation, false, 'DO_NOT_PROMOTE_HISTORICAL_RAW')
  assert.equal(expected.source.sha, canonical.sourceSha)
  for (const request of raw.requests) {
    const body = expected.cases.filter(c => c.channel === 'api' && c.pointer === '/api/' + request.id + '/body')
    assert.equal(body.length, 1, 'WHOLE_BODY_EXPECTATION_REQUIRED')
    assert.equal(body[0].expected.generatedAt, pack.asOf)
  }
  return { pack, raw, expected }
}

async function main() {
  const [handoffArg, outputArg] = process.argv.slice(2)
  assert.ok(handoffArg && outputArg && process.argv.length === 4, 'Usage: node canonical-ui.cjs VERIFIED_HANDOFF NEW_OUTPUT')
  const handoff = path.resolve(handoffArg), output = path.resolve(outputArg)
  assert.ok(!fs.existsSync(output), 'OUTPUT_MUST_BE_NEW')
  const canonicalBytes = fs.readFileSync(path.join(handoff, canonicalRelative))
  assert.equal(hash(canonicalBytes), canonicalHash)
  const canonical = JSON.parse(canonicalBytes)
  const runtime = process.env.S7_RUNTIME_ROOT || '/home/s7an/canonical-qa-20261125'
  const privateRoot = process.env.S7_PRIVATE_ROOT || '/home/s7an/s7-canonical-20261125'
  assert.match(runtime, /^\/home\/s7an\/[a-z0-9-]+$/)
  assert.match(privateRoot, /^\/home\/s7an\/s7-[a-z0-9-]+$/)
  const linux = (...args) => execFileSync('wsl.exe', ['-d', process.env.S7_WSL_DISTRO || 'EduTrack-S7-An-QA', '-u', 's7an', '--cd', runtime, '--exec', ...args],
    { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 }).trim()
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  assert.equal(git('status', '--porcelain', '--', 'frontend'), '')
  assert.equal(linux('git', 'rev-parse', 'HEAD'), runtimeSha)
  assert.equal(linux('git', 'status', '--porcelain'), '')
  const session = JSON.parse(linux('cat', privateRoot + '/session.json'))
  assert.equal(session.runtimeSha, runtimeSha)
  assert.equal(session.canonicalManifestSha256, canonicalHash)
  const sourceReplay = JSON.parse(linux('cat', privateRoot + '/replay/report.json'))
  assert.equal(sourceReplay.status, 'SOURCE_COMPARISON_PASS')
  assert.equal(sourceReplay.officialPass, 0)
  fs.mkdirSync(output, { recursive: true })
  fs.writeFileSync(path.join(output, 'canonical-inputs.json'), canonicalBytes, { flag: 'wx' })
  fs.writeFileSync(path.join(output, 'local-api-db-replay.json'), JSON.stringify(sourceReplay, null, 2) + '\n', { flag: 'wx' })
  const sourceBytes = fs.readFileSync(path.join(handoff, 'sprint7-quan-source-comparison-20261122/expected-source.md'))
  assert.equal(hash(sourceBytes), '07ef924240f8f5edc7b47341c8bf553e5e293e84feab2623d163cfc828b90bc6')
  fs.writeFileSync(path.join(output, 'expected-source.md'), sourceBytes, { flag: 'wx' })
  const report = { kind: 'AN_CANONICAL_LIVE_UI_LOCAL_REPLAY', date: '2026-11-25',
    acceptance: 'PENDING_OFFICIAL_API_DB_WORKFLOW_AND_FINAL_ACCEPTANCE', officialPass: 0,
    uiCheckoutSha: git('rev-parse', 'HEAD'), uiTreeSha: git('rev-parse', 'HEAD:frontend'), uiWorkingTreeClean: true,
    backendRuntimeSha: runtimeSha, expectedSourceSha: canonical.sourceSha, canonicalManifestSha256: canonicalHash,
    runtime: { node: linux('node', '--version'), postgresVersion: session.postgresVersion, wsl: true, separateLocalTestDatabase: true },
    buildManifestSha256: hash(fs.readFileSync(path.join(root, 'frontend/dist/.vite/manifest.json'))),
    runnerSha256: Object.fromEntries(['receive-canonical.py', 'canonical-local.cjs', 'canonical-ui.cjs', 'view-inventory.cjs'].map(f => [f, hash(fs.readFileSync(path.join(__dirname, f)))])),
    localApiDbCounts: sourceReplay.counts, packs: [], checks: [], layoutMeasurements: [], readOnlyChecks: [], pageErrors: [], unexpectedApiMethods: [] }
  const record = (dataset, id, expected, actual, group = 'numeric') => report.checks.push({ dataset, id, group,
    expected, actual, status: isDeepStrictEqual(expected, actual) ? 'PASS' : 'FAIL' })
  const recordLayout = async (page, dataset, id) => {
    const measure = () => page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }))
    const initial = await measure()
    // Chart.js uses ResizeObserver; setViewportSize can return before its canvas has resized.
    // A real overflow is still a failure if the document does not settle within five seconds.
    try {
      await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1, null, { timeout: 5000 })
    } catch (error) { if (error.name !== 'TimeoutError') throw error }
    const settled = await measure()
    report.layoutMeasurements.push({ dataset, id, initial, settled, settleTimeoutMs: 5000 })
    record(dataset, id, true, settled.document <= settled.viewport + 1, 'layout')
  }
  const requireTest = createRequire(path.join(root, 'tests/package.json'))
  const { chromium } = requireTest('playwright')
  const { preview } = await import(pathToFileURL(require.resolve('vite', { paths: [path.join(root, 'frontend')] })).href)
  let browser
  try {
    browser = await chromium.launch({ executablePath: process.env.S7_CHROMIUM_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' })
    report.chromium = browser.version()
    for (const key of ['AB', 'C', 'D']) {
      const descriptor = canonical.packs.find(p => p.key === key)
      const readInput = kind => fs.readFileSync(path.join(handoff, descriptor[kind + 'Path'].slice('docs/evidence/'.length)))
      const rawBytes = readInput('raw'), expectedBytes = readInput('expected')
      const { pack, raw, expected: oracle } = bindPack(canonical, key, rawBytes, expectedBytes)
      const access = JSON.parse(linux('cat', privateRoot + '/views/' + key + '-ui.private.json'))
      const api = JSON.parse(linux('cat', privateRoot + '/replay/' + key + '/actual.private.json'))
      const replay = sourceReplay.packs.find(p => p.key === key)
      assert.equal(access.rawInputSha256, pack.rawSha256); assert.equal(api.rawInputSha256, pack.rawSha256)
      assert.equal(access.asOf, pack.asOf); assert.equal(api.asOf, pack.asOf)
      assert.equal(access.productSha, runtimeSha); assert.equal(api.productSha, runtimeSha)
      assert.equal(replay.sourceExpectedSha256, pack.expectedSha256)
      const historicalActualBytes = readInput('actual')
      assert.equal(hash(historicalActualBytes), pack.actualSha256, 'CANONICAL_HISTORICAL_ACTUAL_BYTES_CHANGED')
      assert.deepEqual(api.data.api, JSON.parse(historicalActualBytes).data.api, 'LOCAL_DTO_DIFFERS_FROM_CANONICAL_HANDOFF')
      report.packs.push({ key, rawSha256: pack.rawSha256, expectedSha256: pack.expectedSha256, asOf: pack.asOf,
        actualMatchesHandoffDto: true, expectedSource: oracle.source })
      fs.mkdirSync(path.join(output, key))
      for (const [file, bytes] of [['raw.json', rawBytes], ['expected.json', expectedBytes]]) fs.writeFileSync(path.join(output, key, file), bytes, { flag: 'wx' })
      fs.writeFileSync(path.join(output, key, 'local-actual.json'), JSON.stringify(api, null, 2) + '\n', { flag: 'wx' })
      assert.equal(new URL(access.origin).hostname, '127.0.0.1')
      const methods = []
      for (const method of ['POST', 'PATCH', 'DELETE']) methods.push((await fetch(access.origin + '/health', { method, redirect: 'error' })).status)
      assert.deepEqual(methods, [405, 405, 405])
      const server = await preview({ root: path.join(root, 'frontend'), preview: { host: '127.0.0.1', port: 0, proxy: { '/api': { target: access.origin } } } })
      let context
      try {
        const origin = 'http://127.0.0.1:' + server.httpServer.address().port
        context = await browser.newContext({ baseURL: origin, viewport: { width: 1440, height: 1000 } })
        await context.route(url => url.origin !== origin, route => route.abort())
        const owner = access.actors.find(a => a.role === 'instructor')
        assert.ok(owner)
        await context.addInitScript(token => localStorage.setItem('auth-storage', JSON.stringify({ state: { token, refreshToken: null }, version: 0 })), owner.accessToken)
        const page = await context.newPage(); page.setDefaultTimeout(15000)
        page.on('pageerror', e => report.pageErrors.push(e.name))
        page.on('request', request => {
          if (new URL(request.url()).pathname.startsWith('/api/') && !['GET', 'OPTIONS'].includes(request.method())) report.unexpectedApiMethods.push(request.method())
        })
        await page.goto('/instructor/dashboard')
        for (const req of raw.requests) {
          const expected = oracle.cases.find(c => c.channel === 'api' && c.pointer === '/api/' + req.id + '/body').expected
          const select = page.getByLabel('Khóa học đã xuất bản')
          await select.waitFor()
          if (await select.inputValue() !== req.courseId) {
            const endpoint = { overview: 'analytics/overview', videos: 'analytics/videos', quizzes: 'analytics/quizzes', risk: 'risk-students' }[req.endpoint]
            const [response] = await Promise.all([page.waitForResponse(r => new URL(r.url()).pathname.endsWith('/courses/' + req.courseId + '/' + endpoint)), select.selectOption(req.courseId)])
            await response.finished()
          }
          const test = id => page.getByTestId(id)
          if (req.endpoint === 'overview') {
            for (const module of expected.modules) {
              const row = test('analytics-module-chart').getByRole('row', { name: new RegExp(module.title) })
              await row.waitFor()
              record(req.dataset, module.moduleId, [String(module.requiredLessons), module.completedStudents + ' / ' + module.eligibleStudents,
                module.requiredLessons === 0 ? 'Module chưa có bài bắt buộc' : metric(module.completionRate, '%')], await row.locator('td').allTextContents())
            }
            record(req.dataset, 'histogram', expected.scoreHistogram.bins.map(b => String(b.count)), await test('analytics-score-histogram').locator('tbody td').allTextContents())
          } else if (req.endpoint === 'videos') {
            const item = expected.items[0], row = page.locator(`[data-video-id="${item.videoId}"]`)
            await row.waitFor()
            record(req.dataset, 'video-row', [metric(item.totalWatchTime, ' giây'), item.positionSampleSessions + ' / ' + item.excludedPositionSessions,
              item.completionSessions + ' phiên · ' + metric(item.videoCompletionRate, '%'), '[0, 10)% · ' + item.dropOffProxy.count + ' phiên · ' + item.dropOffProxy.shareOfSample + '% mẫu'], (await row.locator('td').allTextContents()).slice(0, 4))
            record(req.dataset, 'position-bins', item.positionBins.map(b => String(b.count)), await test('analytics-position-chart').locator('tbody td').allTextContents())
          } else if (req.endpoint === 'quizzes') {
            const item = expected.items[0], row = page.locator(`[data-quiz-id="${item.quizId}"]`)
            await row.waitFor()
            record(req.dataset, 'quiz-row', [item.attemptedStudents + ' / ' + item.eligibleStudents, item.submittedStudents + ' học viên / ' + item.submittedAttempts + ' lượt',
              metric(item.averageScore, ' / 100'), metric(item.passRate, '%'), metric(item.attemptRate, '%'), 'Câu (thứ tự ' + item.hardestQuestion.orderIndex + ') · ' +
              item.hardestQuestion.successRate + '% đúng' + item.hardestQuestion.correctAttempts + ' / ' + item.hardestQuestion.submittedAttempts + ' lượt'], await row.locator('td').allTextContents())
          } else {
            await test('risk-students-table').waitFor()
            record(req.dataset, 'summary', ['activeStudents', 'highRisk', 'moderateRisk', 'onTrack'].map(k => String(expected.summary[k])), await test('risk-summary').locator('p.font-bold').allTextContents())
            record(req.dataset, 'student-order', expected.items.map(s => s.studentId), await test('risk-students-table').locator('tbody tr').evaluateAll(rows => rows.map(row => row.dataset.studentId)))
            const labels = { HIGH_RISK: 'Cảnh báo cao', MODERATE_RISK: 'Cảnh báo vừa', ON_TRACK: 'Chưa có cảnh báo' }
            const reasons = { NEW_ENROLLMENT_GRACE_PERIOD: 'Mới ghi danh trong 7 ngày — đang trong thời gian ân hạn', NO_QUIZ_SUBMISSION: 'Chưa có bài nộp quiz',
              NO_VIDEO_PROGRESS_OVER_7_DAYS: 'Không cập nhật tiến độ video quá 7 ngày', AVERAGE_QUIZ_SCORE_BELOW_50: 'Điểm quiz trung bình dưới 50 trước làm tròn' }
            for (const student of expected.items) {
              const row = page.locator(`[data-student-id="${student.studentId}"]`)
              await row.waitFor()
              const cells = await row.locator('td').allTextContents(), p = student.metrics.courseProgress
              record(req.dataset, student.studentId + '-risk-score', [labels[student.riskLevel], (student.metrics.averageQuizScore === null ? 'Chưa có bài nộp quiz' : metric(student.metrics.averageQuizScore, ' / 100')) + student.metrics.submittedQuizCount + ' quiz đã nộp'], [cells[0], cells[3]])
              record(req.dataset, student.studentId + '-reasons', student.reasons.map(r => reasons[r]), await row.locator('td').nth(1).getByRole('listitem').allTextContents())
              const times = await row.locator('time').evaluateAll(nodes => ({ attributes: nodes.map(n => n.getAttribute('datetime')), text: nodes.map(n => n.textContent) }))
              record(req.dataset, student.studentId + '-timestamps', { attributes: [student.enrolledAt, student.metrics.lastActivityAt], text: [student.enrolledAt, student.metrics.lastActivityAt] }, times)
              record(req.dataset, student.studentId + '-progress', p.percent + '% · ' + p.completedLessons + ' / ' + p.requiredLessons + ' bài bắt buộc', cells[4])
            }
          }
          await recordLayout(page, req.dataset, req.id + '-viewport-1440')
          await page.screenshot({ path: path.join(output, key, req.id + '-1440.jpg'), fullPage: true, type: 'jpeg', quality: 75, animations: 'disabled' })
        }
        if (key !== 'AB') for (const width of [768, 375]) {
          const page = context.pages()[0]
          await page.setViewportSize({ width, height: 1000 })
          await recordLayout(page, 'S7-' + key, 'viewport-' + width)
          await page.screenshot({ path: path.join(output, key, key + '-' + width + '.jpg'), fullPage: true, type: 'jpeg', quality: 75, animations: 'disabled' })
        }
      } finally { await context?.close(); await server.close() }
      const verifier = path.join(__dirname, 'view-inventory.cjs').replaceAll('\\', '/').replace(/^D:/, '/mnt/d')
      assert.equal(linux('node', verifier, runtime, privateRoot + '/replay/' + key + '/access.private.json'), 'UNCHANGED')
      report.readOnlyChecks.push({ key, mutationStatuses: methods, inventoryTables: 16, inventoryUnchanged: true })
      console.log(key + ': real API/UI compared, canonical bytes retained, inventory unchanged')
    }
    assert.deepEqual(report.pageErrors, [])
    assert.deepEqual(report.unexpectedApiMethods, [])
  } catch (error) {
    report.error = { name: error.name, code: error.code || 'UI_COLLECTION_ERROR', message: error.message.split('\n')[0] }
    process.exitCode = 1
  } finally {
    await browser?.close()
    report.uiCounts = { pass: report.checks.filter(c => c.status === 'PASS').length, fail: report.checks.filter(c => c.status === 'FAIL').length, skip: 0 }
    report.collectionComplete = !report.error && report.readOnlyChecks.length === 3
    report.dProgressCoverage = { apiFields: 20, uiRows: 5, officialPass: 0, localMatches: report.checks.filter(c => c.id.endsWith('-progress') && c.status === 'PASS').length }
    if (report.uiCounts.fail) process.exitCode = 1
    fs.writeFileSync(path.join(output, 'ui-comparison.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
    console.log(JSON.stringify({ ui: report.uiCounts, collectionComplete: report.collectionComplete, error: report.error, officialPass: 0 }))
  }
}
if (require.main === module) main().catch(error => { console.error(error.name, error.message); process.exitCode = 1 })
module.exports = { bindPack }
