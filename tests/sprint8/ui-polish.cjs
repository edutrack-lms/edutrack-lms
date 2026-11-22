// Real production UI with intercepted synthetic API boundaries. Not official API/DB evidence.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { createRequire } = require('node:module')
const { pathToFileURL } = require('node:url')
const { createHash } = require('node:crypto')
const root = path.resolve(__dirname, '../..'), frontend = path.join(root, 'frontend')
const hash = b => createHash('sha256').update(b).digest('hex')
const requireTest = createRequire(path.join(root, 'tests/package.json'))
const { chromium } = requireTest('playwright')
const sourceSha = 'b3173bbb8a45d72801d581851742b26e8f87049e'
const doc = execFileSync('git', ['show', sourceSha + ':docs/sprint7-ground-truth.md'], { cwd: root, encoding: 'utf8' })
const payloads = [...doc.matchAll(/```json\s*([\s\S]*?)```/g)].map(m => JSON.parse(m[1]))
const risk = payloads[4], courseId = risk.courseId, lessonId = '75fe9cfc-7929-4363-8106-243e60bf8d9c'
const owner = '11111111-1111-4111-8111-111111111111'
const title = 'Khóa học kiểm thử ' + 'Responsive'.repeat(8)
const course = { id: courseId, title, description: 'Dữ liệu giả lập cho kiểm UI, không phải kết quả official.', instructorId: owner, status: 'published' }
const details = enrolled => ({ ...course, isEnrolled: enrolled, modules: [{ id: 'module', title: 'Nội dung khóa học', lessons: [
  { id: lessonId, title: 'Bài học kiểm thử bàn phím', type: 'video', required: true, videoStatus: 'none' },
] }] })
const progress = { requiredLessons: 2, completedLessons: 0, percent: 0, completed: false }

async function main() {
  const output = path.resolve(process.argv[2])
  assert.ok(process.argv[2] && !fs.existsSync(output), 'Choose a new output directory')
  fs.mkdirSync(output, { recursive: true })
  const report = { scope: 'PRODUCTION_UI_WITH_SYNTHETIC_INTERCEPTED_API', officialPass: 0, fixtureSource: sourceSha,
    uiCheckoutSha: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
    runnerSha256: hash(fs.readFileSync(__filename)), checks: [], errors: [] }
  const record = (id, expected, actual) => {
    assert.deepEqual(actual, expected, id)
    report.checks.push({ id, expected, actual, status: 'PASS' })
  }
  const { preview } = await import(pathToFileURL(require.resolve('vite', { paths: [frontend] })).href)
  const server = await preview({ root: frontend, preview: { host: '127.0.0.1', port: 0 } })
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port
  let browser
  async function fixture(role = 'student', options = {}) {
    const state = { enrolled: false, postCount: 0, failPost: false, failRefresh: false, failChunk: false, ...options }
    const context = await browser.newContext({ baseURL: origin, viewport: { width: options.width || 1440, height: 900 } })
    const actualRole = role || 'student'
    const user = { id: actualRole === 'student' ? 'b0100000-0000-4000-8000-000000000001' : owner, name: 'Tài khoản kiểm thử ' + 'Nguyễn Văn '.repeat(5), email: 'ui@example.test', role: actualRole }
    await context.addInitScript(() => {
      window.__s8EnrollmentClicks = 0
      document.addEventListener('click', event => {
        if (event.isTrusted && event.target instanceof Element && event.target.closest('a,button')) window.__s8EnrollmentClicks++
      })
    })
    if (role) await context.addInitScript(() => localStorage.setItem('auth-storage', JSON.stringify({ state: { token: 'synthetic-ui-only', refreshToken: null }, version: 0 })))
    await context.route('**/*', async route => {
      const url = new URL(route.request().url()), method = route.request().method()
      if (state.failChunk && /InstructorDashboard-[^/]+\.js$/.test(url.pathname)) return route.abort()
      const marker = url.pathname.indexOf('/api/v1')
      if (marker < 0) return url.origin === origin ? route.continue() : route.abort()
      const endpoint = url.pathname.slice(marker + 7)
      const send = (body, status = 200) => route.fulfill({ status, contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type' }, body: JSON.stringify(body) })
      if (method === 'OPTIONS') return send({})
      if (endpoint === '/auth/me') return send(user)
      if (endpoint === '/auth/login') return send({ user, accessToken: 'synthetic-ui-only', refreshToken: 'synthetic-ui-refresh-only' })
      if (endpoint === '/courses') return send({ items: [course], total: 1, page: 1, limit: 100 })
      if (endpoint === '/me/courses') return send({ items: [], total: 0, page: 1, limit: 10 })
      if (endpoint === '/courses/' + courseId + '/enroll') {
        state.postCount++
        if (state.failPost) return send({ message: 'INTERNAL_PRIVATE_DETAILS_MUST_NOT_RENDER' }, 500)
        state.enrolled = true; return send({}, 201)
      }
      if (endpoint === '/courses/' + courseId) {
        if (state.enrolled && state.failRefresh) return send({}, 503)
        return send(details(state.enrolled))
      }
      if (endpoint.endsWith('/risk-students')) return send(risk)
      if (endpoint.endsWith('/analytics/overview')) return send({ ...payloads[1], courseId })
      if (endpoint.endsWith('/analytics/videos') || endpoint.endsWith('/analytics/quizzes')) return send({ courseId, generatedAt: risk.generatedAt, items: [], total: 0, page: 1, limit: 20 })
      if (endpoint.endsWith('/analytics')) return send({ courseId, generatedAt: risk.generatedAt, totalStudents: 5,
        submittedStudentQuizPairs: 7, averageScore: 49.995, passRate: 20, completionRate: 0, totalWatchTime: null,
        page: 1, limit: 20, total: 0, items: [] })
      return send({ code: 'UNEXPECTED_MOCK_ENDPOINT' }, 404)
    })
    const page = await context.newPage()
    page.setDefaultTimeout(15000)
    page.on('pageerror', error => { if (!options.failChunk) report.errors.push(error.name) })
    return { context, page, state }
  }
  async function noOverflow(page, id) {
    const size = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }))
    record(id, true, size.scroll <= size.width + 1)
  }
  async function shot(page, name) {
    await page.screenshot({ path: path.join(output, name + '.jpg'), fullPage: true, type: 'jpeg', quality: 70, animations: 'disabled' })
  }
  try {
    browser = await chromium.launch({ executablePath: process.env.S7_CHROMIUM_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' })
    report.chromium = browser.version()
    for (const width of [360, 375, 768, 1440, 1920]) {
      const f = await fixture('student', { width })
      try {
        await f.page.goto('/student/dashboard')
        await f.page.getByText('Bạn chưa đăng ký khóa học nào', { exact: true }).waitFor()
        await noOverflow(f.page, 'student-dashboard-' + width)
        await f.page.getByRole('navigation', { name: 'Điều hướng học viên' }).getByRole('link', { name: 'Khám phá khóa học', exact: true }).click()
        await f.page.getByRole('button', { name: 'Xem chi tiết', exact: true }).waitFor()
        await noOverflow(f.page, 'catalog-' + width)
        if (width === 375) await shot(f.page, 'catalog-375')
        record('catalog-keeps-editor-and-chart-deferred-' + width, false,
          await f.page.evaluate(() => performance.getEntriesByType('resource').some(item => /(?:InstructorDashboard|CourseEditor)-[^/]+\.js/.test(item.name))))
        await f.page.getByRole('button', { name: 'Xem chi tiết', exact: true }).click()
        await f.page.getByRole('button', { name: 'ENROLL NOW', exact: true }).click()
        await f.page.getByRole('button', { name: 'ĐÃ ĐĂNG KÝ', exact: true }).waitFor()
        record('enrollment-from-dashboard-' + width, { clicks: 3, postCount: 1 },
          { clicks: await f.page.evaluate(() => window.__s8EnrollmentClicks), postCount: f.state.postCount })
        await noOverflow(f.page, 'course-detail-' + width)
        const lesson = f.page.getByRole('button', { name: 'Bài học kiểm thử bàn phím', exact: true })
        await lesson.focus(); await f.page.keyboard.press('Enter')
        await f.page.getByText('Chưa có video cho bài học này.', { exact: true }).waitFor()
        record('keyboard-lesson-' + width, true, true)
        await shot(f.page, 'course-' + width)
      } finally { await f.context.close() }
      const i = await fixture('instructor', { width })
      try {
        await i.page.goto('/instructor/dashboard')
        await i.page.getByTestId('risk-students-table').waitFor()
        await noOverflow(i.page, 'instructor-' + width)
        const actual = []
        for (const student of risk.items) actual.push(await i.page.locator(`[data-student-id="${student.studentId}"] td`).last().textContent())
        record('mock-D-progress-display-' + width,
          risk.items.map(s => s.metrics.courseProgress.percent + '% · ' + s.metrics.courseProgress.completedLessons + ' / ' + s.metrics.courseProgress.requiredLessons + ' bài bắt buộc'), actual)
        await shot(i.page, 'instructor-' + width)
      } finally { await i.context.close() }
      const a = await fixture('admin', { width })
      try {
        await a.page.goto('/admin/dashboard')
        await a.page.getByTestId('risk-students-table').waitFor()
        await noOverflow(a.page, 'admin-' + width)
        if (width === 375) await shot(a.page, 'admin-375')
      } finally { await a.context.close() }
    }
    const retry = await fixture('student', { failPost: true })
    try {
      await retry.page.goto('/courses/' + courseId)
      await retry.page.getByRole('button', { name: 'ENROLL NOW' }).click()
      await retry.page.getByRole('alert').filter({ hasText: 'Không thể đăng ký khóa học' }).waitFor()
      record('enroll-error-does-not-expose-backend-details', false, (await retry.page.locator('body').textContent()).includes('INTERNAL_PRIVATE_DETAILS'))
      retry.state.failPost = false; retry.state.failRefresh = true
      await retry.page.getByRole('button', { name: 'ENROLL NOW' }).click()
      await retry.page.getByRole('button', { name: 'TẢI LẠI KHÓA HỌC' }).waitFor()
      retry.state.failRefresh = false
      await retry.page.getByRole('button', { name: 'TẢI LẠI KHÓA HỌC' }).click()
      await retry.page.getByRole('button', { name: 'ĐÃ ĐĂNG KÝ' }).waitFor()
      record('refresh-retry-does-not-repeat-successful-enroll', 2, retry.state.postCount)
    } finally { await retry.context.close() }
    const guest = await fixture(null, { width: 375 })
    try {
      await guest.page.goto('/courses/' + courseId)
      await guest.page.getByRole('button', { name: 'Đăng nhập để đăng ký' }).click()
      await guest.page.getByLabel('Địa chỉ Email', { exact: true }).waitFor()
      await noOverflow(guest.page, 'login-375')
      await shot(guest.page, 'login-375')
      await guest.page.getByLabel('Địa chỉ Email', { exact: true }).fill('ui@example.test')
      await guest.page.getByLabel('Mật khẩu', { exact: true }).fill('synthetic-password-only')
      await guest.page.getByRole('button', { name: 'Đăng nhập hệ thống' }).click()
      await guest.page.waitForURL('**/courses/' + courseId)
      record('login-returns-to-requested-course-without-auto-enrolling', 0, guest.state.postCount)
      await noOverflow(guest.page, 'guest-return-375')
    } finally { await guest.context.close() }
    const invalidReturn = await fixture(null)
    try {
      await invalidReturn.context.addInitScript(() => history.replaceState({ ...history.state, usr: { from: 'https://example.invalid/private' } }, ''))
      await invalidReturn.page.goto('/login')
      await invalidReturn.page.getByLabel('Địa chỉ Email', { exact: true }).fill('ui@example.test')
      await invalidReturn.page.getByLabel('Mật khẩu', { exact: true }).fill('synthetic-password-only')
      await invalidReturn.page.getByRole('button', { name: 'Đăng nhập hệ thống' }).click()
      await invalidReturn.page.waitForURL('**/student/dashboard')
      record('login-refuses-external-return-target', '/student/dashboard', new URL(invalidReturn.page.url()).pathname)
    } finally { await invalidReturn.context.close() }
    const failure = await fixture('instructor', { failChunk: true })
    try {
      await failure.page.goto('/instructor/dashboard')
      await failure.page.getByRole('button', { name: 'Tải lại trang', exact: true }).waitFor()
      failure.state.failChunk = false
      await failure.page.getByRole('button', { name: 'Tải lại trang', exact: true }).click()
      await failure.page.getByTestId('risk-students-table').waitFor()
      record('route-chunk-failure-has-working-reload', true, true)
    } finally { await failure.context.close() }
    record('no-unexpected-page-errors', [], report.errors)
  } catch (error) {
    report.error = { name: error.name, message: error.message.split('\n')[0] }
    process.exitCode = 1
  } finally {
    await browser?.close(); await server.close()
    report.counts = { pass: report.checks.length, fail: report.error ? 1 : 0, officialPass: 0 }
    fs.writeFileSync(path.join(output, 'browser-checks.json'), JSON.stringify(report, null, 2) + '\n')
    console.log(JSON.stringify({ counts: report.counts, error: report.error }))
  }
}
main().catch(error => { console.error(error.name, error.message); process.exitCode = 1 })
