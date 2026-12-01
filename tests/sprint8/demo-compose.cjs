// A01–A06 prechecks on an isolated local candidate, never a Mac deployment/release sign-off.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const { createRequire } = require('node:module')
const { isDeepStrictEqual } = require('node:util')
const { prepareDemo } = require('./demo-fixture.cjs')
const { checkFlows } = require('../sprint7/ui-supplemental.cjs')
const root = path.resolve(__dirname, '../..')
const candidate = '94b3f4127e9e34a51236275013eb861c8b98e12f'
const digest = bytes => createHash('sha256').update(bytes).digest('hex')

async function main() {
  const [outputArg] = process.argv.slice(2)
  assert.ok(outputArg && process.argv.length === 3)
  const output = path.resolve(outputArg)
  assert.ok(!fs.existsSync(output), 'CHOOSE_NEW_EVIDENCE_DIRECTORY')
  const runtime = '/home/s7an/s8-demo-candidate-20261201', privateDir = '/home/s7an/s8-an-demo-20261201'
  const linux = (...args) => execFileSync('wsl.exe', ['-d', 'EduTrack-S7-An-QA', '-u', 's7an', '--cd', runtime, '--exec', ...args],
    { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 }).trim()
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  const launch = (action, ...args) => linux('node', 'scripts/sprint7-local.cjs', action, privateDir, ...args)
  assert.equal(linux('git', 'rev-parse', 'HEAD'), candidate)
  assert.equal(linux('git', 'status', '--porcelain'), '')
  assert.equal(git('rev-parse', 'HEAD:frontend'), linux('git', 'rev-parse', 'HEAD:frontend'))
  const state = JSON.parse(linux('cat', privateDir + '/state.json'))
  const origin = 'http://127.0.0.1:' + state.port
  assert.equal(state.repository, runtime); assert.match(state.project, /^edutrack-s7-ac11-[a-f0-9]{8}$/)
  assert.equal(state.advancedEnabled, true)
  fs.mkdirSync(output, { recursive: true })
  const report = { kind: 'AN_S8_DEMO_LOCAL_CANDIDATE_PRECHECK', date: '2026-12-01', timezone: 'Asia/Bangkok',
    environment: 'Windows Chrome → WSL2 Docker Compose → Nginx/Backend/PostgreSQL test volume',
    applicationSha: candidate, frontendTreeSha: git('rev-parse', 'HEAD:frontend'), harnessCheckoutSha: git('rev-parse', 'HEAD'),
    targetAcceptance: 'NOT_RUN_ON_QUAN_MAC', releaseCandidateFrozen: false, wholeSprintAccepted: false,
    runnerSha256: Object.fromEntries(['demo-compose.cjs', 'demo-fixture.cjs', '../sprint7/ui-supplemental.cjs'].map(f => [f, digest(fs.readFileSync(path.join(__dirname, f)))])),
    origin, project: state.project, checks: [], pageErrors: [], faultInjection: [], pending: ['Mac target smoke/peer', 'Q08 release freeze/T07 pipeline', 'A07 final Mac handoff'],
    backupMachine: 'NONE — latest Quan/user decision; do not invent a second-machine PASS' }
  let stage = 'media', contextData = { route: '/', role: 'guest', viewport: null }, browser, fixture
  const verify = (id, input, expected, actual, scope = 'REAL_COMPOSE_API_UI') => {
    const result = isDeepStrictEqual(expected, actual) ? 'PASS' : 'FAIL'
    report.checks.push({ id, ...contextData, input, expected, actual, result, scope })
    assert.equal(result, 'PASS', id)
    console.log('PASS ' + id)
  }
  const openContexts = new Set()
  try {
    const media = await fetch(origin + '/fixtures/lesson-120s.mp4')
    assert.equal(media.status, 200)
    const mediaHash = digest(Buffer.from(await media.arrayBuffer()))
    const range = await fetch(origin + '/fixtures/lesson-120s.mp4', { headers: { Range: 'bytes=0-31' } })
    verify('A01-MEDIA', 'Synthetic local MP4, Range and exact bytes', { sha256: digest(fs.readFileSync(path.join(root, 'tests/fixtures/lesson-120s.mp4'))), range: 206 }, { sha256: mediaHash, range: range.status })
    const password = linux('cat', privateDir + '/demo_password')
    assert.match(password, /^[a-f0-9]{48}$/)
    stage = 'prepare-fixture'
    const prepared = await prepareDemo({ origin, password, reviewVideo: async id => {
      assert.equal(JSON.parse(launch('review-video', id).split(/\r?\n/)[0]).status, 'READY')
    } })
    fixture = prepared.fixture
    const { actors, tokens, call, request } = prepared
    const privateFixture = JSON.stringify({ applicationSha: candidate, fixture, actors })
    const fixtureFile = 'demo-fixture-' + fixture.suffix + '.json'
    linux('node', '-e', "require('node:fs').writeFileSync(process.argv[1],process.argv[2],{mode:0o600,flag:'wx'})", privateDir + '/' + fixtureFile, privateFixture)
    report.privateFixtureFile = fixtureFile
    report.fixture = { ...fixture, questions: fixture.questions.map(q => ({ id: q.id, points: q.points })) }
    report.accounts = Object.fromEntries(Object.entries(actors).map(([key, a]) => [key, { email: a.email, role: a.role }]))
    verify('A01-ROLES', 'Roles returned by real login and /auth/me, not localStorage elevation',
      ['instructor', 'instructor', 'admin', 'student'], ['instructor', 'other', 'admin', 'student'].map(key => actors[key].role))
    const requireTest = createRequire(path.join(root, 'tests/package.json'))
    const { chromium } = requireTest('playwright')
    browser = await chromium.launch({ executablePath: process.env.S7_CHROMIUM_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' })
    report.chromium = browser.version()
    async function contextFor(actor, width = 1440) {
      const context = await browser.newContext({ baseURL: origin, viewport: { width, height: 950 } })
      openContexts.add(context)
      await context.route(url => url.origin !== origin, route => route.abort())
      context.on('page', page => page.on('pageerror', error => report.pageErrors.push(error.name)))
      if (actor) {
        const page = await context.newPage()
        await loginUi(page, actor)
      }
      return context
    }
    async function loginUi(page, actor) {
      await page.goto('/login')
      await page.getByLabel('Địa chỉ Email', { exact: true }).fill(actors[actor].email)
      await page.getByLabel('Mật khẩu', { exact: true }).fill(password)
      await page.getByRole('button', { name: 'Đăng nhập hệ thống' }).click()
      const role = actors[actor].role === 'instructor' ? 'instructor' : actors[actor].role
      await page.waitForURL('**/' + role + '/dashboard')
    }
    async function close(context) { await context.close(); openContexts.delete(context) }
    async function layout(page, id) {
      await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1, null, { timeout: 5000 })
      const actual = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }))
      verify(id, 'No document horizontal overflow after chart resize; tables may scroll internally', true, actual.scroll <= actual.width + 1)
    }
    async function shot(page, name) {
      await page.screenshot({ path: path.join(output, name + '.jpg'), fullPage: true, type: 'jpeg', quality: 70, animations: 'disabled' })
    }
    stage = 'dashboard-enroll-responsive'
    for (const width of [360, 375, 768, 1440, 1920]) {
      const actor = 'width' + width, context = await contextFor(actor, width), page = await context.newPage()
      try {
        contextData = { route: '/student/dashboard → /courses → /courses/' + fixture.courseId, role: 'student', viewport: width }
        await page.goto('/student/dashboard')
        await page.getByText('Bạn chưa đăng ký khóa học nào', { exact: true }).waitFor()
        await page.evaluate(() => { window.__demoClicks = 0; document.addEventListener('click', e => {
          if (e.isTrusted && e.target instanceof Element && e.target.closest('a,button')) window.__demoClicks++
        }) })
        let posts = 0
        page.on('request', req => { if (req.method() === 'POST' && new URL(req.url()).pathname.endsWith('/enroll')) posts++ })
        await page.getByRole('navigation', { name: 'Điều hướng học viên' }).getByRole('link', { name: 'Khám phá khóa học', exact: true }).click()
        const card = page.getByRole('heading', { name: fixture.title, exact: true }).locator('..').locator('..')
        await card.waitFor()
        await layout(page, 'A02-CATALOG-' + width)
        await card.getByRole('button', { name: 'Xem chi tiết', exact: true }).click()
        await page.getByRole('button', { name: 'ENROLL NOW', exact: true }).click()
        await page.getByRole('button', { name: 'ĐÃ ĐĂNG KÝ', exact: true }).waitFor()
        verify('A02-ENROLL-' + width, 'Three trusted UI clicks from Dashboard; real POST enroll', { clicks: 3, posts: 1 }, { clicks: await page.evaluate(() => window.__demoClicks), posts })
        await layout(page, 'A02-DETAIL-' + width)
        await shot(page, 'student-' + width)
      } finally { await close(context) }
    }
    stage = 'guest-return'
    {
      const context = await contextFor(null, 375), page = await context.newPage()
      try {
        contextData = { route: '/courses/' + fixture.courseId + ' → /login → course', role: 'guest/student', viewport: 375 }
        let posts = 0
        page.on('request', req => { if (req.method() === 'POST' && new URL(req.url()).pathname.endsWith('/enroll')) posts++ })
        await page.goto('/courses/' + fixture.courseId)
        await page.getByRole('button', { name: 'Đăng nhập để đăng ký' }).click()
        await page.getByLabel('Địa chỉ Email', { exact: true }).fill(actors.guest.email)
        await page.getByLabel('Mật khẩu', { exact: true }).fill(password)
        await page.getByRole('button', { name: 'Đăng nhập hệ thống' }).click()
        await page.waitForURL('**/courses/' + fixture.courseId)
        await page.getByRole('button', { name: 'ENROLL NOW', exact: true }).waitFor()
        verify('A02-GUEST-RETURN', 'Real login returns to requested course without automatic enrollment', { returned: true, enrollPosts: 0 }, { returned: new URL(page.url()).pathname === '/courses/' + fixture.courseId, enrollPosts: posts })
      } finally { await close(context) }
    }
    stage = 'transport-retry-controls'
    for (const acceptedStatus of [201, 409]) {
      const actor = 'retry' + acceptedStatus, context = await contextFor(actor), page = await context.newPage()
      try {
        contextData = { route: '/courses/' + fixture.courseId, role: 'student', viewport: 1440 }
        await page.goto('/courses/' + fixture.courseId)
        await page.getByRole('button', { name: 'ENROLL NOW', exact: true }).waitFor()
        if (acceptedStatus === 409) await call(actor, 'POST', '/courses/' + fixture.courseId + '/enroll', 201)
        let posts = 0, failNextRead = true
        page.on('request', req => { if (req.method() === 'POST' && new URL(req.url()).pathname.endsWith('/enroll')) posts++ })
        await page.route(url => url.pathname === '/api/v1/courses/' + fixture.courseId, route => {
          if (route.request().method() === 'GET' && failNextRead) { failNextRead = false; return route.abort('connectionfailed') }
          return route.continue()
        })
        const response = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/enroll'))
        await page.getByRole('button', { name: 'ENROLL NOW', exact: true }).click()
        assert.equal((await response).status(), acceptedStatus)
        await page.getByRole('button', { name: 'TẢI LẠI KHÓA HỌC' }).waitFor()
        await page.getByRole('button', { name: 'TẢI LẠI KHÓA HỌC' }).click()
        await page.getByRole('button', { name: 'ĐÃ ĐĂNG KÝ', exact: true }).waitFor()
        verify('A02-GET-ONLY-RETRY-' + acceptedStatus, 'Abort one GET transport after real POST ' + acceptedStatus + '; retry must not POST', { acceptedStatus, browserEnrollPosts: 1 }, { acceptedStatus, browserEnrollPosts: posts }, 'REAL_API_WITH_ONE_ABORTED_GET_CONTROL')
        report.faultInjection.push({ id: 'A02-GET-ONLY-RETRY-' + acceptedStatus, transportOnly: true, mockedResponse: false, abortedGets: 1 })
      } finally { await close(context) }
    }
    stage = 'three-core-flows'
    contextData = { route: 'course/student/instructor/admin', role: 'multiple real logged-in roles', viewport: 1440 }
    await checkFlows({ env: { instructor: 'instructor', other: 'other', student: 'student', admin: 'admin' }, contextFor,
      baseURL: origin, tokenFor: actor => tokens.get(actor), routes: ['/analytics/overview', '/analytics/videos', '/analytics/quizzes', '/risk-students'],
      output, mediaUrl: fixture.mediaUrl, prepareVideo: async lessonId => {
        assert.equal(JSON.parse(launch('review-video', lessonId).split(/\r?\n/)[0]).status, 'READY'); return { status: 'ready' }
      }, setAdvanced: async enabled => {
        const info = JSON.parse(launch('up', '--advanced=' + enabled).split(/\r?\n/).at(-1)); assert.equal(info.advancedEnabled, enabled)
      }, verify })
    launch('up', '--advanced=true')
    stage = 'quiz-sticky-completion'
    {
      await call('quiz', 'POST', '/courses/' + fixture.courseId + '/enroll', 201)
      const context = await contextFor('quiz'), page = await context.newPage()
      try {
        contextData = { route: '/courses/' + fixture.courseId, role: 'student', viewport: 1440 }
        await page.goto('/courses/' + fixture.courseId)
        await page.getByRole('button', { name: 'Quiz demo — điểm đạt 60%', exact: true }).click()
        const definition = await call('quiz', 'GET', '/quizzes/' + fixture.quizId, 200)
        verify('A04-QUIZ-NO-EARLY-ANSWER-REVEAL', 'Enrolled student before submitting', false, JSON.stringify(definition).includes('"isCorrect"'))
        await page.getByTestId('start-quiz-btn').click()
        async function answer(labels) {
          for (const [index, label] of labels.entries()) await page.locator(`label:has(input[name="question-${fixture.questions[index].id}"])`).filter({ hasText: label }).locator('input').check()
          page.once('dialog', dialog => dialog.accept())
          await page.getByTestId('submit-quiz-btn').click()
          await page.getByTestId('quiz-result-container').waitFor()
        }
        await answer(['A — Đúng', 'B — Sai'])
        await page.getByText('Đã hoàn thành 1 / 2 bài học bắt buộc', { exact: true }).waitFor()
        verify('A04-GRADE-60', '3/5 earned points, quiz required, video not complete', { score: '60', coursePercent: 50 }, { score: await page.getByTestId('quiz-result-score').textContent(), coursePercent: (await call('quiz', 'GET', '/courses/' + fixture.courseId, 200)).courseProgress.percent })
        await page.getByTestId('retry-quiz-btn').click()
        await answer(['B — Sai', 'B — Sai'])
        const detail = await call('quiz', 'GET', '/courses/' + fixture.courseId, 200)
        const progress = detail.modules.flatMap(m => m.lessons).find(l => l.id === fixture.quizLessonId).progress
        verify('A04-QUIZ-STICKY', 'Failed retake must preserve prior completion and best score basis', { latestScore: '0', quizCompleted: true, coursePercent: 50 }, { latestScore: await page.getByTestId('quiz-result-score').textContent(), quizCompleted: progress.completed, coursePercent: detail.courseProgress.percent })
        await shot(page, 'quiz-sticky')
      } finally { await close(context) }
    }
    stage = 'instructor-admin-responsive'
    for (const actor of ['instructor', 'admin']) for (const width of [360, 375, 768, 1440, 1920]) {
      const context = await contextFor(actor, width), page = await context.newPage()
      try {
        contextData = { route: '/' + actor + '/dashboard', role: actor, viewport: width }
        await page.goto(contextData.route)
        await page.getByLabel('Khóa học đã xuất bản').selectOption(fixture.courseId)
        await page.getByTestId('risk-students-table').waitFor()
        await page.getByTestId('analytics-video-table').waitFor()
        await layout(page, 'A05-' + actor.toUpperCase() + '-' + width)
        await shot(page, actor + '-' + width)
      } finally { await close(context) }
    }
    stage = 'handoff-fixture-preserved'
    const fresh = await call('fresh', 'GET', '/courses/' + fixture.courseId, 200)
    const ownerDetail = await call('instructor', 'GET', '/courses/' + fixture.courseId, 200)
    const content = ownerDetail.modules.flatMap(m => m.lessons)
    verify('A01-FRESH-DEMO-READY', 'Untouched student reserved for actual presentation; private credentials retained',
      { enrolled: false, video: 'ready', quiz: 'published' }, { enrolled: fresh.isEnrolled, video: content.find(l => l.id === fixture.videoLessonId).videoStatus, quiz: content.find(l => l.id === fixture.quizLessonId).quizStatus })
    verify('NO-PAGE-ERRORS', 'All real UI flows, excluding deliberate network aborts', [], report.pageErrors)
  } catch (error) {
    report.failure = { stage, type: error.name, code: /^[A-Z0-9_]+$/.test(error.code || '') ? error.code : undefined }
    console.error('DEMO_PRECHECK_STOPPED ' + stage + ' ' + error.name)
    process.exitCode = 1
  } finally {
    for (const context of openContexts) try { await context.close() } catch { /* process cleanup below */ }
    await browser?.close()
    report.counts = { pass: report.checks.filter(c => c.result === 'PASS').length, fail: report.checks.filter(c => c.result === 'FAIL').length + (report.failure && !report.checks.some(c => c.result === 'FAIL') ? 1 : 0) }
    report.collectionComplete = !report.failure
    report.fixtureRetained = !!fixture
    fs.writeFileSync(path.join(output, 'checks.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
    console.log(JSON.stringify({ counts: report.counts, complete: report.collectionComplete, failure: report.failure, targetAcceptance: report.targetAcceptance }))
  }
}
main().catch(() => { console.error('DEMO_PRECHECK_SETUP_FAILED (private details omitted)'); process.exitCode = 1 })
