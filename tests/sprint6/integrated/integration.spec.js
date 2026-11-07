import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

const output = path.resolve(process.env.S6_EVIDENCE_DIR || path.resolve(import.meta.dirname, '../../../docs/evidence/sprint6-an-integration-20261102'));
const metrics = { totalStudents: ['total-students', ''], submittedStudentQuizPairs: ['submitted-pairs', ''], averageScore: ['average-score', ' / 100'], passRate: ['pass-rate', '%'], completionRate: ['completion-rate', '%'], totalWatchTime: ['total-watch-time', ' giây'] };
let session, db, browserVersion;
const results = [];
test.beforeAll(async ({ browser }) => {
  browserVersion = browser.version();
  session = JSON.parse(await fs.readFile(path.join(process.env.S6_PRIVATE_DIR, 'session.json'), 'utf8'));
  const cfg = JSON.parse(await fs.readFile(path.join(process.env.S6_PRIVATE_DIR, 'database.json'), 'utf8'));
  db = new pg.Pool({ host: cfg.host, port: cfg.port, database: cfg.database, user: cfg.runtimeUser, password: cfg.runtimePassword, options: `-c search_path=${session.schema},public` });
});
test.afterAll(async () => {
  await fs.mkdir(output, { recursive: true });
  let earlier = [];
  try { earlier = JSON.parse(await fs.readFile(path.join(output, 'results.json'), 'utf8')).results; } catch { /* first worker */ }
  const merged = new Map([...earlier, ...results].map(item => [item.name, item]));
  const requests = await (await fetch('http://127.0.0.1:5197/__probe/observations')).json();
  await fs.writeFile(path.join(output, 'watch-requests.json'), JSON.stringify({
    note: 'Only method/path/numeric samples/server replies; no auth headers or JWT. Deliberately lost reply is tagged after actual DB commit.',
    requests,
  }, null, 2) + '\n');
  await fs.writeFile(path.join(output, 'results.json'), JSON.stringify({
    backendHead: session.productSha, mainIncluded: 'ce7c895ce19372972ec788378278a04435bf41bb',
    node: process.version, chromium: browserVersion,
    kind: 'Real API and restricted-runtime PostgreSQL; technical seeds separated from native video telemetry; not official #42 expected',
    results: [...merged.values()],
  }, null, 2) + '\n');
  await db?.end();
});

async function control(request, data) { expect((await request.post('/__probe/control', { data })).ok()).toBe(true); }
async function open(page, url, token = session.instructorToken) {
  // Set storage on the same origin before loading the app; do not stack init
  // scripts whose ordering could accidentally restore a previous actor.
  await page.goto('/__probe/ready');
  await page.evaluate(value => localStorage.setItem('auth-storage', JSON.stringify({ state: { token: value, refreshToken: null }, version: 0 })), token);
  await page.goto(url);
}
async function stats(request, courseId, page = 1, limit = 20) {
  const response = await request.get(`/api/v1/courses/${courseId}/analytics?page=${page}&limit=${limit}`, { headers: { Authorization: `Bearer ${session.instructorToken}` } });
  expect(response.status()).toBe(200); return response.json();
}
async function cards(page, expected) {
  for (const [field, [id, unit]] of Object.entries(metrics)) {
    await expect(page.getByTestId(`analytics-${id}`).locator('p').first()).toHaveText(expected[field] == null ? 'Chưa có dữ liệu' : `${expected[field]}${unit}`);
  }
}
async function dashboard(page, courseId) {
  await open(page, '/instructor/dashboard');
  await page.getByLabel('Khóa học đã xuất bản').selectOption(courseId);
  await expect(page.getByTestId('instructor-analytics-metrics')).toBeVisible();
}
async function screenshot(page, name, text) {
  await fs.mkdir(output, { recursive: true });
  await page.evaluate(message => {
    document.getElementById('s6-evidence')?.remove();
    const banner = document.createElement('div'); banner.id = 's6-evidence'; banner.textContent = message;
    banner.style.cssText = 'padding:12px;background:#dbeafe;color:#1e3a8a;font:bold 13px sans-serif;text-align:center';
    document.body.prepend(banner); window.scrollTo(0, 0);
  }, `HEAD 01a3c63 · DB TEST LOCAL / RUNTIME HẠN CHẾ · ${text}`);
  await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: true });
}
async function sessions(course) {
  return (await db.query(`SELECT w.id,l.id AS lesson_id,w.session_watch_seconds::float AS seconds,w.max_position,w.ended_at
    FROM watch_sessions w JOIN video_assets v ON v.id=w.video_id JOIN lessons l ON l.id=v.lesson_id JOIN modules m ON m.id=l.module_id
    WHERE m.course_id=$1 AND w.student_id=$2 ORDER BY w.tracking_started_at,w.id`, [course.id, session.studentId])).rows;
}
async function observeEvents(page) {
  await page.locator('video').evaluate(video => {
    window.nativeWatchEvents = [];
    for (const type of ['playing', 'pause', 'waiting', 'seeking', 'seeked', 'ratechange', 'ended']) {
      video.addEventListener(type, event => window.nativeWatchEvents.push({ type, trusted: event.isTrusted, at: performance.now(), position: video.currentTime, rate: video.playbackRate }));
    }
  });
}
async function play(page, course) {
  await open(page, `/courses/${course.id}`, session.studentToken);
  await page.getByText(course.lessons[0].title, { exact: true }).click();
  await expect(page.locator('video')).toBeVisible();
  await page.locator('video').evaluate(video => new Promise(resolve => {
    if (video.readyState >= 2) resolve(); else video.addEventListener('loadeddata', resolve, { once: true });
  }));
  await observeEvents(page);
  await page.locator('video').evaluate(video => video.play());
  await expect.poll(async () => (await sessions(course)).length).toBe(1);
  await expect.poll(() => page.locator('video').evaluate(video => video.currentTime)).toBeGreaterThan(0.15);
}
async function pause(page, course) {
  await page.locator('video').evaluate(video => video.pause());
  const position = await page.locator('video').evaluate(video => video.currentTime);
  // A previous waiting/seek flush may already be positive. Wait for the sample
  // at the actual paused position, rather than accepting an older DB value.
  await expect.poll(async () => {
    const observations = await (await page.request.get('/__probe/observations')).json();
    const last = observations.filter(o => o.path.includes(course.lessons[0].id) && o.method === 'PUT' && o.status === 200).at(-1);
    return !!last && Math.abs(last.sample.currentTime - position) < 0.15 && (await sessions(course))[0].seconds === last.saved.sessionWatchSeconds;
  }).toBe(true);
}
async function eventEvidence(page) {
  const events = await page.evaluate(() => window.nativeWatchEvents);
  expect(events.length).toBeGreaterThan(0);
  expect(events.every(e => e.trusted)).toBe(true);
  return events;
}

test('six KPI values match three original technical datasets, including null and known zero', async ({ page, request }) => {
  for (const item of session.cases) {
    const api = await stats(request, item.courseId);
    for (const field of Object.keys(metrics)) expect(api[field]).toBe(item.initialSyntheticExpected[field]);
    await dashboard(page, item.courseId); await cards(page, item.initialSyntheticExpected);
    for (const id of ['score-distribution', 'module-progress']) await expect(page.getByTestId(`analytics-${id}-pending`)).toContainText('Chưa có dữ liệu');
    if (!api.totalStudents) await expect(page.getByTestId('analytics-course-empty')).toBeVisible();
    const name = item.title.includes('Cold-start') ? 'cold-start' : item.title.includes('In-progress') ? 'in-progress' : 'benchmark';
    await screenshot(page, `dashboard-${name}`, 'TECHNICAL FIXTURE / COUNTER SEED, KHÔNG PHẢI TELEMETRY VIDEO');
    results.push({ name: `technical-${name}`, expected: item.initialSyntheticExpected, actual: Object.fromEntries(Object.keys(metrics).map(k => [k, api[k]])), pass: true });
  }
});

test('course selection, actual page 2, name filter, empty page API and seeded watch zero keep global headline', async ({ page, request }) => {
  const item = session.paginated;
  await dashboard(page, item.id); await cards(page, item.expected);
  await page.getByLabel('Lọc tên trong trang hiện tại').fill('không khớp');
  await expect(page.getByText('Không có học viên khớp tên trong trang hiện tại.')).toBeVisible();
  await cards(page, item.expected);
  await page.getByRole('button', { name: 'Trang sau' }).click();
  await expect(page.getByTestId('analytics-page-progress')).toContainText('Trang 2: 3 / 23');
  await expect(page.getByLabel('Lọc tên trong trang hiện tại')).toHaveValue(''); await cards(page, item.expected);
  const empty = await stats(request, item.id, 99, 1); expect(empty.items).toHaveLength(0);
  for (const field of Object.keys(metrics)) expect(empty[field]).toBe(item.expected[field]);
  await screenshot(page, 'dashboard-page-2', 'QA DATASET 23 STUDENTS / COUNTER 0 LÀ SEED');
  results.push({ name: 'real-pagination-and-filter', expected: item.expected, page2Items: 3, emptyApiPage: 99, pass: true });
});

test('known zero quiz score/pass/completion/watch counters retain all units through the real API', async ({ page, request }) => {
  const item = session.zeroResults, api = await stats(request, item.id);
  for (const field of Object.keys(metrics)) expect(api[field]).toBe(item.expected[field]);
  await dashboard(page, item.id); await cards(page, item.expected);
  await screenshot(page, 'dashboard-known-zero', 'QA SEED: CÁC KPI BẰNG 0 ĐÃ BIẾT, KHÔNG PHẢI NULL');
  results.push({ name: 'known-zero-api-ui', expected: item.expected, pass: true });
});

test('real-response loading skeleton, transport failure/retry, and empty instructor catalog stay distinct', async ({ page, request }) => {
  await control(request, { delayAnalytics: 900 });
  await open(page, '/instructor/dashboard');
  await expect(page.getByTestId('analytics-loading')).toBeVisible();
  await expect(page.getByTestId('instructor-analytics-metrics')).toBeVisible();
  await control(request, { delayAnalytics: 0, failAnalytics: 1 });
  await page.getByLabel('Khóa học đã xuất bản').selectOption(session.cases[0].courseId);
  await expect(page.getByRole('alert')).toContainText('Không thể tải thống kê khóa học');
  await screenshot(page, 'dashboard-network-error', 'LỖI VẬN CHUYỂN CỐ Ý; KHÔNG PHẢI EMPTY STATE');
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByTestId('instructor-analytics-metrics')).toBeVisible();
  await open(page, '/instructor/dashboard', session.emptyOwnerToken);
  await expect(page.getByText('Chưa có khóa học đã xuất bản để xem thống kê.')).toBeVisible();
  results.push({ name: 'loading-error-retry-empty-catalog', faultInjection: 'Delay before real API response; one deliberately injected gateway 503', pass: true });
});

test('actual video playing and pause write request/DB counters and live Dashboard watch KPI', async ({ page, request }) => {
  const course = session.playback['play-pause'];
  expect((await stats(request, course.id)).totalWatchTime).toBe(null);
  await play(page, course); await page.waitForTimeout(2200); await pause(page, course);
  const before = await sessions(course); await page.waitForTimeout(2200); const after = await sessions(course);
  expect(after[0].seconds).toBe(before[0].seconds); expect(after[0].seconds).toBeGreaterThan(1.5);
  const events = await eventEvidence(page);
  const api = await stats(request, course.id); expect(api.totalWatchTime).toBe(after[0].seconds);
  await screenshot(page, 'player-playing-paused', 'VIDEO PHÁT THỰC; COUNTER TỪ REQUEST/DB');
  await dashboard(page, course.id); await cards(page, api);
  await screenshot(page, 'dashboard-real-telemetry', 'WATCH TIME TỪ PHIÊN VIDEO THỰC, KHÔNG SEED COUNTER');
  results.push({ name: 'native-playing-pause-and-live-kpi', before, after, events, apiWatchTime: api.totalWatchTime, pass: true });
});

test('actual seek and playback rate 2x/0.5x use elapsed playing time, not media-position delta', async ({ page }) => {
  const course = session.playback['seek-rate']; await play(page, course);
  await page.locator('video').evaluate(video => { video.playbackRate = 2; });
  const start = Date.now(); await page.waitForTimeout(2200); await pause(page, course);
  const wall = (Date.now() - start) / 1000, first = (await sessions(course))[0].seconds;
  expect(first).toBeGreaterThan(1.5); expect(first).toBeLessThan(wall + 1);
  await page.locator('video').evaluate(video => { video.currentTime = 75; });
  await expect.poll(() => page.locator('video').evaluate(video => !video.seeking)).toBe(true);
  await page.waitForTimeout(400); const sought = (await sessions(course))[0].seconds;
  expect(sought - first).toBeLessThan(0.3);
  await page.locator('video').evaluate(video => { video.playbackRate = 0.5; return video.play(); });
  await page.waitForTimeout(2200); await page.locator('video').evaluate(video => video.pause());
  await expect.poll(async () => (await sessions(course))[0].seconds).toBeGreaterThan(sought + 1.5);
  const after = await sessions(course); expect(after[0].seconds - sought).toBeLessThan(3.5);
  await screenshot(page, 'player-seek-rate', 'SEEK VÀ RATE 2X / 0.5X THỰC; ĐỐI CHIẾU WALL-CLOCK / DB');
  results.push({ name: 'native-seek-and-rate', wallAt2x: wall, first, afterSeek: sought, after, events: await eventEvidence(page), pass: true });
});

test('real stream starvation produces native waiting; buffering duration does not increase the counter', async ({ page, request }) => {
  const course = session.playback.buffer;
  await control(request, { blockMedia: true });
  try {
    await play(page, course);
    await expect.poll(() => page.locator('video').evaluate(video => video.readyState < 3 && !video.paused && window.nativeWatchEvents.some(e => e.type === 'waiting')), { timeout: 20000 }).toBe(true);
    await expect.poll(async () => (await sessions(course))[0].seconds).toBeGreaterThan(0);
    const before = await sessions(course);
    expect(before[0].seconds).toBeGreaterThan(0);
    await page.waitForTimeout(2500); const after = await sessions(course);
    expect(after[0].seconds).toBe(before[0].seconds);
    await screenshot(page, 'player-buffering', 'NGẮT LUỒNG MEDIA THỰC → NATIVE WAITING; COUNTER KHÔNG TĂNG');
    await control(request, { blockMedia: false });
    await expect.poll(() => page.evaluate(() => window.nativeWatchEvents.filter(e => e.type === 'playing').length)).toBeGreaterThan(1);
    await page.waitForTimeout(1500);
    await pause(page, course); // Wait for this pause's sample to reach the DB.
    const resumed = await sessions(course);
    const events = await eventEvidence(page);
    const pausedAt = events.findLastIndex(event => event.type === 'pause');
    const playingAt = events.findLastIndex(event => event.type === 'playing');
    const waitingAt = events.findLastIndex(event => event.type === 'waiting');
    expect(waitingAt).toBeGreaterThanOrEqual(0);
    expect(playingAt).toBeGreaterThan(waitingAt);
    expect(pausedAt).toBeGreaterThan(playingAt);
    expect(events.slice(playingAt + 1, pausedAt).some(event => ['waiting', 'seeking', 'ended'].includes(event.type))).toBe(false);
    const waitingSeconds = (events[playingAt].at - events[waitingAt].at) / 1000;
    const resumedPlayingSeconds = (events[pausedAt].at - events[playingAt].at) / 1000;
    const storedDeltaSeconds = resumed[0].seconds - after[0].seconds;
    const toleranceSeconds = 0.35; // Event scheduling and stored counter rounding.
    expect(waitingSeconds).toBeGreaterThanOrEqual(2.5);
    expect(storedDeltaSeconds).toBeGreaterThan(1);
    // A buffering interval incorrectly added on resume must fail this upper
    // bound, even when no heartbeat was sent during the short waiting period.
    expect(Math.abs(storedDeltaSeconds - resumedPlayingSeconds)).toBeLessThanOrEqual(toleranceSeconds);
    results.push({ name: 'native-buffering', before, duringWaiting: after, resumed,
      timing: { waitingSeconds, resumedPlayingSeconds, storedDeltaSeconds, toleranceSeconds }, events, pass: true });
  } finally { await control(request, { blockMedia: false }); }
});

test('a lost response after DB commit retries the same session/counter without double counting', async ({ page, request }) => {
  const course = session.playback.retry; await play(page, course); await page.waitForTimeout(1800);
  await control(request, { dropWatchResponse: 1 });
  await pause(page, course);
  await expect.poll(async () => (await (await request.get('/__probe/observations')).json()).some(o => o.path.includes(course.lessons[0].id) && o.deliberatelyLostResponse)).toBe(true);
  const before = await sessions(course);
  await page.context().setOffline(true); await page.waitForTimeout(600); await page.context().setOffline(false);
  await expect.poll(async () => (await (await request.get('/__probe/observations')).json()).filter(o => o.path.includes(course.lessons[0].id) && o.method === 'PUT').length).toBeGreaterThan(2);
  const after = await sessions(course), observations = (await (await request.get('/__probe/observations')).json()).filter(o => o.path.includes(course.lessons[0].id));
  expect(after).toHaveLength(1); expect(after[0].seconds).toBe(before[0].seconds);
  expect(observations.filter(o => o.method === 'POST')).toHaveLength(1);
  expect(new Set(observations.filter(o => o.method === 'PUT').map(o => o.path)).size).toBe(1);
  results.push({ name: 'post-commit-response-loss-retry', before, after, observations, events: await eventEvidence(page), pass: true });
});

test('changing lessons flushes the old session and sends new traffic only to the new lesson', async ({ page, request }) => {
  const course = session.playback.change; await play(page, course); await page.waitForTimeout(1500);
  const oldId = course.lessons[0].id, newId = course.lessons[1].id;
  await page.getByText(course.lessons[1].title, { exact: true }).click();
  await expect.poll(() => page.locator('video').getAttribute('src')).toContain(newId);
  await page.locator('video').evaluate(video => video.play()); await page.waitForTimeout(1600);
  await page.locator('video').evaluate(video => video.pause());
  await expect.poll(async () => (await sessions(course)).length).toBe(2);
  const before = await sessions(course); await page.waitForTimeout(10500);
  const after = await sessions(course); expect(after.find(s => s.lesson_id === oldId).seconds).toBe(before.find(s => s.lesson_id === oldId).seconds);
  const observations = (await (await request.get('/__probe/observations')).json()).filter(o => o.path.includes(oldId) || o.path.includes(newId));
  const old = observations.filter(o => o.path.includes(oldId)), fresh = observations.filter(o => o.path.includes(newId));
  expect(old.filter(o => o.method === 'POST')).toHaveLength(1); expect(fresh.filter(o => o.method === 'POST')).toHaveLength(1);
  expect(old.at(-1).sample.ended).toBe(true);
  results.push({ name: 'native-lesson-change', before, after, observations, pass: true });
});
