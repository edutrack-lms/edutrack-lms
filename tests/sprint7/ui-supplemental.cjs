// Additional A4 and #47 checks on the production frontend with a local backend.
const assert = require('node:assert/strict')
const path = require('node:path')

const panels = [
  { id: 'overview', title: 'Phân tích toàn khóa', ready: 'analytics-module-chart',
    empty: ['Khóa học chưa có module.', 'Chưa có bài nộp.'] },
  { id: 'video', title: 'Phân tích video', ready: 'analytics-video-table',
    empty: ['Chưa có video sẵn sàng với thời lượng hợp lệ.'] },
  { id: 'quiz', title: 'Phân tích quiz', ready: 'analytics-quiz-table',
    empty: ['Khóa học chưa có quiz.'] },
  { id: 'risk', title: 'Cảnh báo học viên', ready: 'risk-students-table',
    empty: ['Chưa có học viên đang học.'] },
]

const apiCourse = id => `/api/v1/courses/${id}`
const courseChoice = page => page.getByLabel('Khóa học đã xuất bản')
const kpis = page => page.getByTestId('instructor-analytics-metrics')

async function dashboard(page, role, courseId) {
  await page.goto(`/${role}/dashboard`)
  await courseChoice(page).selectOption(courseId)
  await kpis(page).waitFor()
}

async function checkPanels({ page, f, routes, makeApp, setApp, verify, output }) {
  const enabledApp = makeApp(true), disabledApp = makeApp(false)
  const ready = panel => page.getByTestId(panel.ready)
  const emptyMessages = panel => {
    const section = page.getByRole('region', { name: panel.title, exact: true }).last()
    return section.getByTestId('advanced-empty')
  }
  await dashboard(page, 'instructor', f.empty)
  for (const panel of panels) {
    await ready(panel).waitFor()
    verify(`PANEL-${panel.id}-EMPTY`, 'Khóa trống trên API thật', panel.empty, await emptyMessages(panel).allTextContents())
  }

  for (const [index, panel] of panels.entries()) {
    const endpoint = apiCourse(f.course) + routes[index]
    const matches = url => url.pathname === endpoint
    const section = page.getByRole('region', { name: panel.title, exact: true }).last()
    const error = section.getByTestId('advanced-error')
    const loading = section.getByTestId('advanced-loading')
    const others = panels.filter(item => item !== panel)
    setApp((req, res) => {
      const pathname = new URL(req.url, 'http://127.0.0.1').pathname
      return (pathname === endpoint ? disabledApp : enabledApp)(req, res)
    })
    await dashboard(page, 'instructor', f.course)
    await error.waitFor()
    await Promise.all(others.map(item => ready(item).waitFor()))
    const before = await kpis(page).locator('p.font-bold').allTextContents()
    const errors = await page.getByTestId('advanced-error').count()
    const message = await error.getByText(/đang được tắt/).isVisible()
    const othersBefore = await Promise.all(others.map(item => ready(item).isVisible()))
    if (panel.id === 'video') await section.screenshot({ path: path.join(output, 'video-error.jpg'), type: 'jpeg' })

    setApp(enabledApp)
    let release
    const gate = new Promise(resolve => { release = resolve })
    await page.route(matches, async route => {
      await gate
      await route.continue()
    }, { times: 1 })
    const response = page.waitForResponse(r => matches(new URL(r.url())) && r.status() === 200)
    let busy, stale, othersWhileLoading
    try {
      await section.getByTestId('advanced-retry').click()
      await loading.waitFor()
      busy = await loading.getAttribute('aria-busy')
      stale = await ready(panel).count()
      othersWhileLoading = await Promise.all(others.map(item => ready(item).isVisible()))
      if (panel.id === 'video') await section.screenshot({ path: path.join(output, 'video-loading.jpg'), type: 'jpeg' })
    } finally { release() }
    await response
    await ready(panel).waitFor()
    verify(`PANEL-${panel.id}-RETRY`, 'Chỉ endpoint này tắt rồi bật. Giữ request khi bấm Thử lại.',
      { errors: 1, message: true, othersBefore: [true,true,true], busy: 'true', stale: 0,
        othersWhileLoading: [true,true,true], recovered: true, kpisPreserved: true },
      { errors, message, othersBefore, busy, stale, othersWhileLoading,
        recovered: await error.count() === 0,
        kpisPreserved: JSON.stringify(before) === JSON.stringify(await kpis(page).locator('p.font-bold').allTextContents()) })
  }
}

async function checkFlows({ env, contextFor, baseURL, tokenFor, routes, output, verify,
  mediaUrl, prepareVideo, setAdvanced }) {
  const { instructor, other, student, admin } = env

  async function request(actor, method, endpoint, body) {
    const response = await fetch(baseURL + endpoint, { method, redirect: 'error',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenFor(actor)}` },
      body: body === undefined ? undefined : JSON.stringify(body) })
    return { status: response.status, body: await response.json() }
  }
  async function call(actor, method, endpoint, status, body) {
    const result = await request(actor, method, endpoint, body)
    assert.equal(result.status, status, `${method} ${endpoint} returned ${result.body.code ?? result.status}`)
    return result.body
  }
  const actors = []
  async function pageFor(actor) {
    const context = await contextFor(actor)
    actors.push(context)
    const page = await context.newPage()
    page.setDefaultTimeout(15000)
    return page
  }
  async function shot(page, name) {
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: path.join(output, name + '.jpg'), type: 'jpeg', quality: 80, fullPage: true, animations: 'disabled' })
  }

  try {
    const draft = await call(instructor, 'POST', '/api/v1/courses', 201, { title: 'S7 E2E - Khóa học mẫu' })
    const course = apiCourse(draft.id)
    const hidden = (await request(student, 'GET', course)).status
    const module = await call(instructor, 'POST', course + '/modules', 201, { title: 'Module E2E', orderIndex: 0 })
    const lessons = `/api/v1/courses/modules/${module.id}/lessons`
    const videoLesson = await call(instructor, 'POST', lessons, 201, {
      title: 'Video mẫu E2E', type: 'video', orderIndex: 0,
      videoAsset: { storageUrl: mediaUrl, duration: 120 },
    })
    const asset = await prepareVideo(videoLesson.id)
    const quizLesson = await call(instructor, 'POST', lessons, 201, { title: 'Quiz mẫu E2E', type: 'quiz', orderIndex: 1 })
    const options = [{ text: 'Có', isCorrect: true }, { text: 'Không', isCorrect: false }]
    const quiz = await call(instructor, 'POST', `/api/v1/lessons/${quizLesson.id}/quiz`, 201, {
      title: 'Quiz E2E', maxAttempts: 3,
      questions: [{ text: 'Câu A', type: 'single', points: 3, options }, { text: 'Câu B', type: 'single', points: 2, options }],
    })
    await call(instructor, 'POST', `/api/v1/quizzes/${quiz.id}/publish`, 200)
    const published = await call(instructor, 'PATCH', course, 200, { status: 'published' })

    const learner = await pageFor(student)
    const coursePage = '/courses/' + draft.id
    await learner.goto(coursePage)
    const enroll = learner.waitForResponse(r => new URL(r.url()).pathname === course + '/enroll' && r.request().method() === 'POST')
    await learner.getByRole('button', { name: 'ENROLL NOW' }).click()
    const enrollStatus = (await enroll).status()
    await learner.getByRole('button', { name: 'ĐÃ ĐĂNG KÝ' }).waitFor()
    await learner.getByText(videoLesson.title, { exact: true }).click()
    const video = learner.locator('video')
    await video.waitFor()
    await video.evaluate(el => el.play())
    await learner.waitForFunction(() => document.querySelector('video')?.currentTime >= 3)
    const save = learner.waitForResponse(r => new URL(r.url()).pathname === `/api/v1/lessons/${videoLesson.id}/progress` && r.request().method() === 'POST')
    await video.evaluate(el => el.pause())
    const saved = await save
    const { lastPosition } = await saved.json()
    assert.ok(lastPosition >= 3 && lastPosition < 108, 'Expected a saved position below the completion threshold')
    await learner.reload()
    await learner.getByText(videoLesson.title, { exact: true }).click()
    await learner.waitForFunction(pos => {
      const el = document.querySelector('video')
      return el && !el.seeking && Math.abs(el.currentTime - pos) <= 1
    }, lastPosition)
    verify('E2E-01', 'Tạo/publish bằng API; học viên enroll, phát, pause và mở lại qua UI',
      { draft: 'draft', unpublishedStatus: 404, published: 'published', asset: 'ready', enroll: 201, save: 200, resumed: true },
      { draft: draft.status, unpublishedStatus: hidden, published: published.status, asset: asset.status,
        enroll: enrollStatus, save: saved.status(), resumed: Math.abs(await video.evaluate(el => el.currentTime) - lastPosition) <= 1 })

    await learner.getByText(quizLesson.title, { exact: true }).click()
    await learner.getByTestId('start-quiz-btn').click()
    for (const [question, answer] of [[quiz.questions[0], 'Có'], [quiz.questions[1], 'Không']]) {
      await learner.locator(`label:has(input[name="question-${question.id}"])`).filter({ hasText: answer }).locator('input').check()
    }
    learner.once('dialog', dialog => dialog.accept())
    await learner.getByTestId('submit-quiz-btn').click()
    await learner.getByTestId('quiz-result-container').waitFor()
    await learner.getByText('Đã hoàn thành 1 / 2 bài học bắt buộc', { exact: true }).waitFor()
    await shot(learner, 'e2e-quiz-result')
    const detail = await call(student, 'GET', course, 200)
    const progress = detail.modules.flatMap(item => item.lessons).find(lesson => lesson.id === quizLesson.id).progress
    const ownerPage = await pageFor(instructor)
    await dashboard(ownerPage, 'instructor', draft.id)
    const row = ownerPage.locator(`[data-quiz-id="${quiz.id}"]`)
    await row.waitFor()
    const overview = await call(instructor, 'GET', course + '/analytics/overview', 200)
    verify('E2E-02', 'Học viên chọn đúng câu 3 điểm, sai câu 2 điểm. Quiz bắt buộc, video chưa hoàn thành.',
      { result: '60', passed: 'ĐẠT (PASSED)', quizProgress: 100, courseProgress: 50, histogram: [0,0,0,1,0], dashboardScore: '60 / 100', dashboardPass: '100%' },
      { result: await learner.getByTestId('quiz-result-score').textContent(),
        passed: await learner.getByTestId('quiz-result-status').textContent(), quizProgress: progress.percent,
        courseProgress: detail.courseProgress.percent, histogram: overview.scoreHistogram.bins.map(bin => bin.count),
        dashboardScore: await row.locator('td').nth(2).textContent(), dashboardPass: await row.locator('td').nth(3).textContent() })

    const otherCourse = await call(other, 'POST', '/api/v1/courses', 201, { title: 'S7 E2E - Khóa của GV khác', status: 'published' })
    const otherPage = await pageFor(other), adminPage = await pageFor(admin)
    await dashboard(otherPage, 'instructor', otherCourse.id)
    await dashboard(adminPage, 'admin', draft.id)
    await adminPage.getByTestId('risk-students-table').locator('tbody tr').first().waitFor()
    const optionsFor = page => courseChoice(page).locator('option').evaluateAll(options => options.map(option => option.value))
    const stateOn = await Promise.all([
      request(instructor, 'GET', apiCourse(otherCourse.id) + routes[0]),
      request(instructor, 'GET', apiCourse(otherCourse.id) + routes[3]),
      request(other, 'GET', course + routes[0]),
      request(other, 'GET', course + routes[3]),
      request(admin, 'GET', course + routes[0]),
      request(admin, 'GET', course + routes[3]),
    ])
    const ownership = !(await optionsFor(otherPage)).includes(draft.id) && !(await optionsFor(ownerPage)).includes(otherCourse.id)
    const adminOptions = await optionsFor(adminPage)
    await setAdvanced(false)
    await dashboard(adminPage, 'admin', draft.id)
    await adminPage.getByTestId('advanced-error').nth(3).waitFor()
    await shot(adminPage, 'e2e-admin-feature-off')
    const stateOff = await Promise.all([
      request(other, 'GET', course + routes[3]),
      request(admin, 'GET', course + routes[0]),
      request(admin, 'GET', course + routes[3]),
      request(admin, 'GET', course + '/analytics'),
      request(student, 'GET', course),
    ])
    verify('E2E-03', 'Hai instructor, admin và học viên trước/sau ADVANCED_ANALYTICS_ENABLED=false',
      { ownership: true, adminBoth: true, on: [403,403,403,403,200,200], off: [403,503,503,200,200], errors: 4, kpis: 6, enrolled: true },
      { ownership, adminBoth: [draft.id, otherCourse.id].every(id => adminOptions.includes(id)),
        on: stateOn.map(r => r.status), off: stateOff.map(r => r.status), errors: await adminPage.getByTestId('advanced-error').count(),
        kpis: await kpis(adminPage).locator('h3').count(), enrolled: stateOff[4].body.isEnrolled })
  } finally {
    for (const context of actors) await context.close()
  }
}

module.exports = async args => {
  const context = await args.contextFor(args.env.instructor)
  try {
    const page = await context.newPage()
    page.setDefaultTimeout(15000)
    await checkPanels({ ...args, page })
  } finally { await context.close() }
  const previousFlag = process.env.ADVANCED_ANALYTICS_ENABLED
  try {
    process.env.ADVANCED_ANALYTICS_ENABLED = 'true'
    args.setApp(args.makeApp(undefined, args.env.owner))
    await checkFlows({
      ...args,
      mediaUrl: args.baseURL + '/__s7_test_media.mp4',
      setAdvanced: enabled => { process.env.ADVANCED_ANALYTICS_ENABLED = String(enabled) },
      async prepareVideo(lessonId) {
        const { rows: [row] } = await args.env.owner.query(
          'SELECT xmin::text AS version FROM video_assets WHERE lesson_id = $1', [lessonId])
        return args.reviewVideoAsset(args.env.owner, lessonId, row.version, 'ready')
      },
    })
  } finally {
    if (previousFlag === undefined) delete process.env.ADVANCED_ANALYTICS_ENABLED
    else process.env.ADVANCED_ANALYTICS_ENABLED = previousFlag
  }
}

module.exports.checkFlows = checkFlows
