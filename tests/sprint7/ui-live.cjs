// Sprint 7 FE smoke test against Quân's backend and a disposable PostgreSQL DB.
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { mkdir, writeFile } = require('node:fs/promises')
const http = require('node:http')
const path = require('node:path')
const { createRequire } = require('node:module')
const { pathToFileURL } = require('node:url')
const { createHash } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { setTimeout: delay } = require('node:timers/promises')

const root = path.resolve(__dirname, '../..')
const frontend = path.join(root, 'frontend')
const backendSha = '0304f480429265034afaf2c07895f4eab33717dd'
const handoffSha = '298620c1568baa685b02550ac8a794923be7d363'
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()

async function seed(env) {
  const { owner: db, student } = env
  const course = await env.addCourse('S7 AN - Analytics live')
  const empty = await env.addCourse('S7 AN - Khóa học trống')
  const moduleId = await env.addModule(course)
  const optionalModule = await env.addModule(course, 1)
  await db.query("UPDATE modules SET title = CASE WHEN id = $1 THEN 'Module A' ELSE 'Module B' END WHERE id IN ($1,$2)", [moduleId, optionalModule])
  const videos = [], quizzes = []
  for (let i = 0; i < 21; i++) {
    const videoLesson = await env.addLesson(moduleId, 'video', i, i === 0)
    const quizLesson = await env.addLesson(moduleId, 'quiz', 21 + i, i === 0)
    await db.query("UPDATE lessons SET title = CASE WHEN id = $1 THEN $3 ELSE $4 END WHERE id IN ($1,$2)",
      [videoLesson, quizLesson, `Video mẫu ${i + 1}`, `Quiz mẫu ${i + 1}`])
    videos.push((await db.query("INSERT INTO video_assets(lesson_id,storage_url,duration,status) VALUES($1,'https://example.test/v',100,'ready') RETURNING id", [videoLesson])).rows[0].id)
    quizzes.push(await env.addQuiz(quizLesson))
  }
  const high = await env.addUser('S7-Cao')
  const moderate = await env.addUser('S7-Vua')
  await env.enroll(course, high)
  await env.enroll(course, moderate)
  for (let i = 0; i < 20; i++) {
    const learner = i === 0 ? student : await env.addUser(`S7-Moi-${String(i).padStart(2, '0')}`)
    await env.enroll(course, learner, 'active', '2026-11-08T00:00:00')
  }
  for (const [video, watch, position] of [[videos[0],10,5], [videos[0],10,15], [videos[0],10,90], [videos[1],0,0]]) {
    await db.query("INSERT INTO watch_sessions(student_id,video_id,started_at,max_position,session_watch_seconds,tracking_started_at) VALUES($1,$2,'2026-11-09',$3,$4,'2026-11-09T00:00:00Z')",
      [student.id, video, position, watch])
  }
  const question = (await db.query("INSERT INTO questions(quiz_id,text,points,order_index) VALUES($1,'Technical question A',60,1),($1,'Technical question B',40,2) RETURNING id", [quizzes[0]])).rows[0].id
  for (const [learner, attempt, score] of [[high,1,49.99], [high,2,20], [student,1,60]]) {
    const submission = await env.submit(quizzes[0], learner, attempt, score)
    await db.query('INSERT INTO answers(submission_id,question_id,awarded_points) VALUES($1,$2,$3)', [submission, question, score])
  }
  await env.submit(quizzes[1], high, 1, 50)
  return { course, empty, videos, quizzes, high, moderate }
}

async function main() {
  const [handoffArg, outputArg, mode] = process.argv.slice(2)
  const supplemental = mode === '--supplemental'
  assert.ok(handoffArg && outputArg && (!mode || supplemental),
    'Usage: node tests/sprint7/ui-live.cjs <handoff export> <evidence output> [--supplemental]')
  const handoff = path.resolve(handoffArg), output = path.resolve(outputArg)
  const url = new URL(process.env.S7_TEST_DATABASE_URL)
  assert.ok(['postgres:', 'postgresql:'].includes(url.protocol) && url.hostname === '127.0.0.1' &&
    url.pathname === '/edutrack_s7_an_test' && !url.search && !url.hash, 'Use the disposable loopback database edutrack_s7_an_test')
  assert.equal(git('diff', backendSha, handoffSha, '--', 'backend', 'migrations', ':(exclude)backend/tests'), '',
    'Handoff backend product files must match the product SHA')
  for (const entry of git('ls-tree', '-r', '-z', handoffSha, '--', 'backend', 'migrations').split('\0').filter(Boolean)) {
    const [info, file] = entry.split('\t')
    const bytes = readFileSync(path.join(handoff, file))
    const hash = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')
    assert.equal(hash, info.split(' ')[2], `Export differs from the handoff commit: ${file}`)
  }
  assert.equal(git('diff', 'HEAD', '--', 'frontend'), '', 'Use a clean frontend to report an exact UI SHA')
  assert.equal(git('ls-files', '--others', '--exclude-standard', '--', 'frontend'), '', 'Remove untracked frontend files from the test checkout')

  process.env.DATABASE_URL = url.href
  process.env.DATABASE_TRANSPORT = 'tcp'
  process.env.VITE_API_URL = '/api/v1'
  const requireHandoff = createRequire(path.join(handoff, 'ui-live.cjs'))
  const { chromium } = requireHandoff('playwright')
  const { openEnvironment } = requireHandoff('./backend/tests/helpers/sprint7-environment.js')
  const { createApp, pool } = requireHandoff('./backend/index.js')
  process.chdir(frontend) // Tailwind resolves its configuration from the process working directory.
  const { createServer, preview } = await import(pathToFileURL(require.resolve('vite', { paths: [frontend] })).href)
  const report = { uiSha: git('rev-parse', 'HEAD'), backendSha, handoffSha, migrations: '001–006', fixture: 'AN technical UI fixture', checks: [] }
  if (supplemental) {
    const integrationSha = '59a203cc1a3a6df8747b2493b6a577bf0540bd15'
    assert.equal(git('diff', integrationSha, 'HEAD', '--', 'frontend'), '', 'Checkout frontend differs from main under review')
    assert.equal(git('diff', backendSha, integrationSha, '--', 'backend', 'migrations', ':(exclude)backend/tests'), '')
    report.integrationSha = integrationSha
    report.frontendMode = 'production build, preview with same-origin API'
    report.runnerSha256 = Object.fromEntries(['ui-live.cjs', 'ui-supplemental.cjs'].map(file =>
      [file, createHash('sha256').update(readFileSync(path.join(__dirname, file))).digest('hex')]))
  }
  const record = (id, input, expected, actual) => {
    report.checks.push({ id, input, expected, actual, result: 'PASS' })
    console.log('PASS', id)
  }
  const verify = (id, input, expected, actual) => {
    try { assert.deepEqual(actual, expected) }
    catch (error) {
      report.checks.push({ id, input, expected, actual, result: 'FAIL' })
      throw error
    }
    record(id, input, expected, actual)
  }

  await mkdir(output, { recursive: true })
  let env, api, vite, browser
  try {
    env = await openEnvironment()
    report.postgresql = (await env.owner.query('SHOW server_version')).rows[0].server_version
    assert.match(report.postgresql, /^14\./)
    report.clock = env.clock().toISOString()
    const f = await seed(env)
    const makeApp = (enabled, db = env.reader) => createApp({ db, tokenService: env.tokenService, advancedAnalytics: { enabled, clock: env.clock } })
    let app = makeApp(true)
    if (supplemental) {
      const backendRequire = createRequire(path.join(handoff, 'backend/index.js'))
      const transport = backendRequire('express')()
      transport.get('/__s7_test_media.mp4', (req, res) => res.sendFile(path.join(root, 'tests/fixtures/lesson-120s.mp4')))
      transport.use((req, res) => app(req, res))
      api = http.createServer(transport)
    } else api = http.createServer((req, res) => app(req, res))
    await new Promise((resolve, reject) => { api.once('error', reject); api.listen(0, '127.0.0.1', resolve) })
    const target = `http://127.0.0.1:${api.address().port}`
    if (supplemental) {
      vite = await preview({ root: frontend, preview: { host: '127.0.0.1', port: 0, strictPort: true,
        proxy: { '/api/v1': { target }, '/__s7_test_media.mp4': { target } } } })
    } else {
      vite = await createServer({ root: frontend, server: { host: '127.0.0.1', port: 0, proxy: { '/api/v1': { target } } } })
      await vite.listen()
    }
    const baseURL = `http://127.0.0.1:${vite.httpServer.address().port}`
    browser = await chromium.launch({ executablePath: process.env.S7_CHROMIUM_PATH || undefined })
    report.chromium = browser.version()

    const coursePath = `/api/v1/courses/${f.course}`
    const routes = ['/analytics/overview', '/analytics/videos', '/analytics/quizzes', '/risk-students']
    const tokenFor = actor => env.tokenService.issueTokenPair(actor).accessToken
    const requests = async (actor, suffixes = routes) => Promise.all(suffixes.map(async suffix => {
      const r = await fetch(target + coursePath + suffix, { headers: actor ? { Authorization: `Bearer ${tokenFor(actor)}` } : {} })
      const data = await r.json()
      return { status: r.status, data }
    }))
    const contextFor = async actor => {
      const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 920 } })
      if (supplemental) await ctx.route(url => url.origin !== baseURL, route => route.abort())
      await ctx.addInitScript(token => localStorage.setItem('auth-storage', JSON.stringify({
        state: { token, refreshToken: null }, version: 0
      })), tokenFor(actor))
      return ctx
    }
    if (supplemental) {
      const { reviewVideoAsset } = requireHandoff('./backend/services/video-asset.service.js')
      await require('./ui-supplemental.cjs')({
        env, f, contextFor, makeApp, setApp: next => { app = next },
        baseURL, tokenFor, routes, output, verify, reviewVideoAsset,
      })
      return
    }
    const context = await contextFor(env.instructor)
    const page = await context.newPage()
    page.setDefaultTimeout(15000)
    const responses = []
    const pageErrors = []
    page.on('pageerror', error => pageErrors.push(error.message))
    page.on('response', r => {
      const url = new URL(r.url())
      if (r.request().method() === 'GET' && url.pathname.startsWith(coursePath)) {
        responses.push({ path: url.pathname.slice(coursePath.length), query: Object.fromEntries(url.searchParams), status: r.status() })
      }
    })
    const test = id => page.getByTestId(id)
    const select = page.getByLabel('Khóa học đã xuất bản')
    const tables = ['analytics-video-table', 'analytics-quiz-table', 'risk-students-table']
    const riskFilter = test('risk-level-filter')
    const riskSummary = () => test('risk-summary').locator('p.font-bold').allTextContents()
    const row = (table, key, id) => test(table).locator(`tr[data-${key}-id="${id}"]`)
    const cells = locator => locator.locator('td').allTextContents()
    const ready = async () => {
      await test('analytics-module-chart').waitFor()
      await Promise.all(tables.map(id => test(id).waitFor()))
    }
    const screenshot = (name, locator) => locator.screenshot({ path: path.join(output, name + '.jpg'), type: 'jpeg', quality: 80, animations: 'disabled' })

    await page.goto('/instructor/dashboard')
    await select.selectOption(f.course)
    await ready()
    await test('instructor-analytics-metrics').waitFor()
    verify('AN-01', 'Giảng viên mở Dashboard; trình duyệt tự gọi API', [200,200,200,200],
      routes.map(route => responses.find(r => r.path === route && r.status === 200)?.status))
    const [overview, videos, quizzes, risk] = (await requests(env.instructor)).map(r => r.data)
    verify('AN-02', '22 học viên; 2 bài bắt buộc chưa hoàn thành; điểm tốt nhất 49.99/50/60',
      { kpi: ['22','3','53.33 / 100','33.33%','0%','30 giây'], module: ['2','0 / 22','0%'], optional: ['0','0 / 22','Module chưa có bài bắt buộc'], apiHistogram: [0,0,2,1,0], uiHistogram: ['0','0','2','1','0'] },
      { kpi: await test('instructor-analytics-metrics').locator('p.font-bold').allTextContents(),
        module: await cells(test('analytics-module-chart').getByRole('row', { name: /Module A/ })),
        optional: await cells(test('analytics-module-chart').getByRole('row', { name: /Module B/ })),
        apiHistogram: overview.scoreHistogram.bins.map(b => b.count), uiHistogram: await test('analytics-score-histogram').locator('tbody td').allTextContents() })
    const video1 = row(tables[0], 'video', f.videos[0])
    const video2 = row(tables[0], 'video', f.videos[1])
    const video3 = row(tables[0], 'video', f.videos[2])
    await video1.getByRole('button').click()
    await test('analytics-position-chart').getByRole('heading', { name: /Video mẫu 1$/ }).waitFor()
    verify('AN-03', 'Video 100 giây: 3 phiên tại 5/15/90%, 10 giây mỗi phiên; video 2 có phiên 0; video 3 không có phiên',
      { api: [30,3,1,33.33,'0_10',0,null], ui: ['30 giây','3 / 0','1 phiên · 33.33%','[0, 10)% · 1 phiên · 33.33% mẫu','0 giây','Chưa có dữ liệu'], bins: ['1','1','0','0','0','0','0','0','0','1'] },
      { api: [videos.items[0].totalWatchTime, videos.items[0].positionSampleSessions, videos.items[0].completionSessions,
        videos.items[0].videoCompletionRate, videos.items[0].dropOffProxy.binKey, videos.items[1].totalWatchTime, videos.items[2].totalWatchTime],
        ui: [...(await cells(video1)).slice(0,4), (await cells(video2))[0], (await cells(video3))[0]],
        bins: await test('analytics-position-chart').locator('tbody td').allTextContents() })
    const quizRow = row(tables[1], 'quiz', f.quizzes[0])
    verify('AN-04', 'Quiz 1: điểm tốt nhất 49.99 và 60; lượt sau điểm 20; câu 2 không có lời giải đúng',
      { api: [2,3,55,50,9.09,2], ui: ['2 / 22','2 học viên / 3 lượt','55 / 100','50%','9.09%','Câu (thứ tự 2) · 0% đúng0 / 3 lượt'] },
      { api: [quizzes.items[0].submittedStudents, quizzes.items[0].submittedAttempts, quizzes.items[0].averageScore, quizzes.items[0].passRate, quizzes.items[0].attemptRate,
        quizzes.items[0].hardestQuestion?.orderIndex], ui: await cells(quizRow) })
    const high = row(tables[2], 'student', f.high.id)
    const moderate = row(tables[2], 'student', f.moderate.id)
    verify('AN-05', 'Học viên cũ có điểm TB 49.995 hoặc chưa nộp quiz; 20 học viên trong 7 ngày ân hạn',
      { api: { activeStudents:22, highRisk:1, moderateRisk:1, onTrack:20 }, ui: ['22','1','1','20'],
        high: ['Cảnh báo cao','Không cập nhật tiến độ video quá 7 ngàyĐiểm quiz trung bình dưới 50 trước làm tròn','50 / 1002 quiz đã nộp'],
        moderate: ['Cảnh báo vừa','Chưa có bài nộp quiz0 quiz đã nộp'] },
      { api: risk.summary, ui: await riskSummary(), high: (await cells(high)).filter((_, i) => [0,1,3].includes(i)),
        moderate: (await cells(moderate)).filter((_, i) => [0,3].includes(i)) })

    const riskPage2 = (await requests(env.instructor, ['/risk-students?page=2&limit=20&riskLevel=ALL']))[0].data
    for (const [index, label, key, id] of [[0,'video','video',f.videos[20]], [1,'quiz','quiz',f.quizzes[20]], [2,'cảnh báo','student',riskPage2.items[0].studentId]]) {
      await page.getByRole('button', { name: `${label}: trang sau` }).click()
      await row(tables[index], key, id).waitFor()
      verify(`AN-06-${index + 1}`, `Trang 2 của ${label}`, index === 2 ? 2 : 1, await test(tables[index]).locator('tbody tr').count())
    }
    await riskFilter.selectOption('HIGH_RISK')
    await high.waitFor()
    verify('AN-07', 'Lọc HIGH_RISK từ trang 2; tổng hợp giữ nguyên', { count: 1, totals: ['22','1','1','20'], query: { page:'1', limit:'20', riskLevel:'HIGH_RISK' } },
      { count: await test(tables[2]).locator('tbody tr').count(), totals: await riskSummary(), query: responses.findLast(r => r.query.riskLevel === 'HIGH_RISK')?.query })
    await screenshot('risk-filter', page.getByRole('region', { name: 'Bảng cảnh báo học viên' }))
    for (const [level, count, label] of [['MODERATE_RISK',1,'Cảnh báo vừa'], ['ON_TRACK',20,'Chưa có cảnh báo'], ['ALL',20,'Cảnh báo cao']]) {
      const response = page.waitForResponse(r => {
        const url = new URL(r.url())
        return url.pathname === coursePath + '/risk-students' && url.searchParams.get('riskLevel') === level
      })
      await riskFilter.selectOption(level)
      const r = await response
      const rows = test(tables[2]).locator('tbody tr')
      await rows.first().getByRole('cell', { name: label, exact: true }).waitFor()
      verify(`AN-07-${level}`, `Lọc riskLevel=${level}`, { status:200, count, totals:['22','1','1','20'] },
        { status:r.status(), count:await rows.count(), totals:await riskSummary() })
    }
    await select.selectOption(f.empty)
    await test('analytics-course-empty').waitFor()
    await ready()
    verify('AN-08', 'Đổi sang khóa không có ghi danh/video/quiz', { rows: [0,0,0], summary: ['0','0','0','0'], filter: 'ALL' },
      { rows: await Promise.all(tables.map(id => test(id).locator('tbody tr').count())), summary: await riskSummary(), filter: await riskFilter.inputValue() })

    // Delay only delivery: keep the real response from PostgreSQL and release it after the course changes.
    const delayedUrl = url => url.pathname === coursePath + '/risk-students'
    let release, fetched, delivered
    const waitForRelease = new Promise(resolve => { release = resolve })
    const waitForFetch = new Promise(resolve => { fetched = resolve })
    const waitForDelivery = new Promise(resolve => { delivered = resolve })
    await page.route(delayedUrl, async route => {
      try {
        const response = await route.fetch({ timeout: 10000 })
        fetched(response.status())
        await waitForRelease
        await route.fulfill({ response })
      } catch { fetched(0) }
      finally { delivered() }
    }, { times: 1 })
    try {
      await select.selectOption(f.course)
      const status = await Promise.race([waitForFetch, delay(15000, 0, { ref: false })])
      assert.equal(status, 200, 'No real risk response was captured for the old course')
      await select.selectOption(f.empty)
      await test('analytics-course-empty').waitFor()
      await ready()
      release()
      await waitForDelivery
      verify('AN-08-race', 'Giữ response risk của khóa cũ đến khi khóa trống render rồi mới nhả',
        { oldStatus: 200, selectedCourse: f.empty, summary: ['0','0','0','0'], oldRows: 0 },
        { oldStatus: status, selectedCourse: await select.inputValue(), summary: await riskSummary(), oldRows: await high.count() })
    } finally { release() }

    await select.selectOption(f.course)
    await ready()
    for (const width of [375,768,1440]) {
      await page.setViewportSize({ width, height: 920 })
      const charts = ['analytics-module-chart', 'analytics-score-histogram', 'analytics-position-chart']
      await Promise.all(charts.map(id => test(id).locator('canvas').waitFor()))
      const actual = await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const root = document.documentElement
        const tables = ['analytics-video-table', 'analytics-quiz-table', 'risk-students-table'].map(id => document.querySelector(`[data-testid="${id}"]`).parentElement)
        return { pageOverflow: root.scrollWidth > root.clientWidth, scrollableTables: tables.every(el => getComputedStyle(el).overflowX === 'auto') }
      })
      verify(`AN-09-${width}`, `Dashboard ở ${width}px`, { pageOverflow: false, scrollableTables: true }, actual)
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({ path: path.join(output, `dashboard-${width}.jpg`), type:'jpeg', quality:80, animations:'disabled' })
      if (width === 375) {
        await riskFilter.evaluate(el => el.scrollIntoView({ block: 'start' }))
        await page.screenshot({ path: path.join(output, 'risk-375.jpg'), type: 'jpeg', quality: 80, animations: 'disabled' })
      } else if (width === 1440) {
        await screenshot('analytics-charts', test('analytics-module-chart').locator('..'))
      }
    }
    for (const [actor, status] of [[null,401], [env.student,403], [env.other,403], [env.admin,200]]) {
      verify(`AN-10-${actor === env.other ? 'non-owner' : actor?.role || 'anonymous'}`, 'Cùng khóa học; kiểm tra quyền trên 4 GET',
        Array(4).fill(status), (await requests(actor)).map(r => r.status))
    }
    for (const [actor, route, allowed] of [[env.other,'/instructor/dashboard',false], [env.student,'/instructor/dashboard',false], [env.admin,'/admin/dashboard',true]]) {
      const roleContext = await contextFor(actor)
      try {
        const rolePage = await roleContext.newPage()
        await rolePage.goto(route)
        if (allowed) {
          await rolePage.getByLabel('Khóa học đã xuất bản').selectOption(f.course)
          await rolePage.getByTestId('risk-students-table').waitFor()
        } else if (actor === env.other) {
          await rolePage.getByText('Chưa có khóa học đã xuất bản để xem thống kê.', { exact: true }).waitFor()
        } else await rolePage.getByRole('heading', { name: '403', exact: true }).waitFor()
        verify(`AN-10-UI-${actor === env.other ? 'non-owner' : actor.role}`, `Truy cập ${route} với role ${actor.role}`,
          allowed, await rolePage.getByTestId('risk-students-table').isVisible())
      } finally { await roleContext.close() }
    }
    app = makeApp(false)
    await page.reload()
    await select.selectOption(f.course)
    const errors = test('advanced-error')
    await errors.nth(3).waitFor()
    await test('instructor-analytics-metrics').waitFor()
    const statusCodes = async suffixes => (await requests(env.instructor, suffixes)).map(r => [r.status, r.data.code ?? null])
    verify('AN-11', 'Tắt advanced flag ở backend', { api: [...Array(4).fill([503,'ADVANCED_ANALYTICS_DISABLED']),[200,null]], ui: 4, basic: true },
      { api: await statusCodes([...routes,'/analytics']), ui: (await errors.allTextContents()).filter(t => t.includes('đang được tắt')).length,
        basic: await test('instructor-analytics-metrics').isVisible() })

    const enabledApp = makeApp(true), disabledApp = makeApp(false)
    app = (req, res) => (req.url.startsWith(coursePath + '/risk-students') ? disabledApp : enabledApp)(req, res)
    await page.reload()
    await select.selectOption(f.course)
    await errors.first().waitFor()
    await test('instructor-analytics-metrics').waitFor()
    await Promise.all(['analytics-module-chart', ...tables.slice(0,2)].map(id => test(id).waitFor()))
    verify('AN-11-isolated', 'Chỉ risk nhận 503 thật từ app tắt flag', { errors: 1, kpi: true, otherPanels: true },
      { errors: await errors.count(), kpi: await test('instructor-analytics-metrics').isVisible(),
        otherPanels: (await Promise.all(['analytics-module-chart', ...tables.slice(0,2)].map(id => test(id).isVisible()))).every(Boolean) })
    app = makeApp(true)
    const corrupt = await env.submit(f.quizzes[2], env.student, 1, null)
    await page.reload()
    await select.selectOption(f.course)
    await errors.nth(2).waitFor()
    await test(tables[0]).waitFor()
    verify('AN-12', 'Thêm một submission submitted/score=NULL vào schema thử nghiệm',
      { api: [[500,'INTERNAL_ERROR'],[200,null],[500,'INTERNAL_ERROR'],[500,'INTERNAL_ERROR']], ui: 3, video: true },
      { api: await statusCodes(), ui: (await errors.allTextContents()).filter(t => t.includes('Không thể tải dữ liệu')).length, video: await test(tables[0]).isVisible() })
    await env.owner.query('DELETE FROM submissions WHERE id = $1', [corrupt])
    for (const title of ['Phân tích toàn khóa', 'Phân tích quiz', 'Cảnh báo học viên']) {
      await page.locator(`section[aria-label="${title}"]`).filter({ has: test('advanced-retry') }).last().getByTestId('advanced-retry').click()
    }
    await ready()
    verify('AN-13', 'Xóa đúng bản ghi tổng hợp lỗi trong schema riêng rồi bấm Thử lại ở từng panel', { errors: 0, pageErrors: [] },
      { errors: await errors.count(), pageErrors })
    report.browserRequests = responses
  } catch (error) {
    report.failure = String(error)
    throw error
  } finally {
    for (const close of [
      () => browser?.close(), () => vite?.close(),
      () => api?.listening && new Promise(resolve => api.close(resolve)), () => env?.close(), () => pool.end()
    ]) {
      try { await close() } catch (error) { (report.cleanupErrors ??= []).push(String(error)) }
    }
    report.counts = { pass: report.checks.filter(c => c.result === 'PASS').length,
      fail: report.checks.filter(c => c.result === 'FAIL').length, completed: !report.failure && !report.cleanupErrors }
    await writeFile(path.join(output, 'checks.json'), JSON.stringify(report, null, 2) + '\n')
    assert.ok(!report.cleanupErrors, 'Fixture cleanup failed; see checks.json')
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
