// New synthetic demo data via real APIs. No reset/delete of existing datasets.
const assert = require('node:assert/strict')
const { randomBytes } = require('node:crypto')

async function prepareDemo({ origin, password, reviewVideo }) {
  const actors = {}, tokens = new Map(), suffix = randomBytes(4).toString('hex')
  const request = async (actor, method, route, body) => {
    const response = await fetch(origin + '/api/v1' + route, { method, redirect: 'error', signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/json', ...(actor ? { Authorization: 'Bearer ' + tokens.get(actor) } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body) })
    return { status: response.status, body: await response.json() }
  }
  const call = async (actor, method, route, status, body) => {
    const result = await request(actor, method, route, body)
    assert.equal(result.status, status, method + ' ' + route)
    return result.body
  }
  async function login(key, email, role) {
    const session = await call(null, 'POST', '/auth/login', 200, { email, password })
    assert.equal(session.user.role, role)
    const identity = { id: session.user.id, email, role }
    actors[key] = identity; tokens.set(key, session.accessToken)
    const me = await call(key, 'GET', '/auth/me', 200)
    assert.equal(me.role, role)
  }
  for (const [key, email, role] of [
    ['instructor', 's5.demo.instructor@example.test', 'instructor'],
    ['other', 's7.local.other-instructor@example.test', 'instructor'],
    ['admin', 's5.demo.admin@example.test', 'admin'],
    ['student', 's5.demo.new@example.test', 'student'],
  ]) await login(key, email, role)
  const newStudents = ['fresh', 'guest', 'retry201', 'retry409', 'quiz', ...[360, 375, 768, 1440, 1920].map(w => 'width' + w)]
  for (const key of newStudents) {
    const email = 's8.' + suffix + '.' + key + '@demo.example.test'
    await call(null, 'POST', '/auth/register', 201, { name: 'An demo ' + key, email, password })
    await login(key, email, 'student')
  }
  const title = 'S8 Demo ' + suffix + ' — Video, Quiz và Analytics cho buổi bảo vệ EduTrack'
  const course = await call('instructor', 'POST', '/courses', 201, { title, description: 'Fixture demo kỹ thuật riêng, không phải expected official hoặc dataset benchmark.' })
  const module = await call('instructor', 'POST', '/courses/' + course.id + '/modules', 201, { title: 'Thực hành EduTrack', orderIndex: 0 })
  const lessons = '/courses/modules/' + module.id + '/lessons'
  const mediaUrl = origin + '/fixtures/lesson-120s.mp4'
  const video = await call('instructor', 'POST', lessons, 201, { title: 'Video demo 120 giây', type: 'video', required: true, orderIndex: 0,
    videoAsset: { storageUrl: mediaUrl, duration: 120 } })
  await reviewVideo(video.id)
  const quizLesson = await call('instructor', 'POST', lessons, 201, { title: 'Quiz demo — điểm đạt 60%', type: 'quiz', required: true, orderIndex: 1 })
  const quiz = await call('instructor', 'POST', '/lessons/' + quizLesson.id + '/quiz', 201, {
    title: 'Quiz demo EduTrack', maxAttempts: 3,
    questions: [3, 2].map((points, index) => ({ text: 'Câu demo ' + (index + 1), type: 'single', points,
      options: [{ text: 'A — Đúng', isCorrect: true }, { text: 'B — Sai', isCorrect: false }] })) })
  await call('instructor', 'POST', '/quizzes/' + quiz.id + '/publish', 200)
  await call('instructor', 'PATCH', '/courses/' + course.id, 200, { status: 'published' })
  const detail = await call('fresh', 'GET', '/courses/' + course.id, 200)
  assert.equal(detail.isEnrolled, false)
  return { actors, tokens, request, call, fixture: { suffix, title, courseId: course.id, moduleId: module.id,
    videoLessonId: video.id, quizLessonId: quizLesson.id, quizId: quiz.id, questions: quiz.questions, mediaUrl,
    expected: { points: [3, 2], totalPoints: 5, firstChoices: ['A — Đúng', 'B — Sai'], score: 60, pass: true, afterQuizPercent: 50 } } }
}
module.exports = { prepareDemo }
