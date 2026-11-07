import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';

const output = process.env.S6_EVIDENCE_DIR;
const metrics = { totalStudents: ['total-students', ''], submittedStudentQuizPairs: ['submitted-pairs', ''], averageScore: ['average-score', ' / 100'], passRate: ['pass-rate', '%'], completionRate: ['completion-rate', '%'], totalWatchTime: ['total-watch-time', ' giây'] };
const results = [];
let session, chromium;
test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ browser }) => {
  if (!output || !process.env.S6_PRIVATE_DIR) throw new Error('Explicit evidence and private directories required.');
  session = JSON.parse(await fs.readFile(path.join(process.env.S6_PRIVATE_DIR, 'official-session.json'), 'utf8'));
  chromium = browser.version();
});
test.afterAll(async ({ request }) => {
  const response = await request.get('/__official/report');
  if (!response.ok()) throw new Error('Official report unavailable.');
  await fs.mkdir(output, { recursive: true });
  await fs.writeFile(path.join(output, 'official-results.json'), JSON.stringify({ ...(await response.json()), chromium, browserResults: results }, null, 2) + '\n');
});
async function dashboard(page, item, expected, label, students) {
  await page.goto('/__official/ready');
  await page.evaluate(token => localStorage.setItem('auth-storage', JSON.stringify({ state: { token, refreshToken: null }, version: 0 })), session.instructorToken);
  await page.goto('/instructor/dashboard');
  await page.getByLabel('Khóa học đã xuất bản').selectOption(item.id);
  await expect(page.getByTestId('instructor-analytics-metrics')).toBeVisible();
  for (const [field, [id, unit]] of Object.entries(metrics))
    await expect(page.getByTestId(`analytics-${id}`).locator('p').first()).toHaveText(expected[field] === null ? 'Chưa có dữ liệu' : `${expected[field]}${unit}`);
  for (const student of students) {
    const row = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: student.name, exact: true }) });
    const cells = row.getByRole('cell');
    await expect(cells.nth(0)).toContainText(`${student.courseProgress.percent}%`);
    await expect(cells.nth(0)).toContainText(`${student.courseProgress.completedLessons} / ${student.courseProgress.requiredLessons} bài`);
    await expect(cells.nth(1)).toHaveText(String(student.submittedStudentQuizPairs));
    await expect(cells.nth(2)).toHaveText(student.averageScore === null ? 'Chưa có dữ liệu' : String(student.averageScore));
    await expect(cells.nth(3)).toHaveText(student.passRate === null ? 'Chưa có dữ liệu' : `${student.passRate}%`);
  }
  await page.evaluate(text => {
    const banner = document.createElement('div'); banner.textContent = text;
    Object.assign(banner.style, { background: '#ffedb5', color: '#111', padding: '12px', fontWeight: 'bold', position: 'relative', zIndex: '9999' });
    document.body.prepend(banner);
  }, `QUÂN / QA #42 / ${label} / Progress & Watch Time baseline là fixture, không phải playback`);
  await fs.mkdir(output, { recursive: true });
  await page.screenshot({ path: path.join(output, `${label}.png`), fullPage: true });
}
for (const key of ['cold', 'progress', 'benchmark']) {
  test(`${key}: official expected reaches real Dashboard from API/DB/operator snapshot`, async ({ page, request }) => {
    const item = session.cases[key];
    const reply = await request.get(`/api/v1/courses/${item.id}/analytics`, { headers: { Authorization: `Bearer ${session.instructorToken}` } });
    expect(reply.status()).toBe(200);
    const api = await reply.json();
    for (const field of Object.keys(metrics)) expect(api[field]).toBe(item.expected[field]);
    await dashboard(page, item, item.expected, `${key}-baseline`, api.items);
    if (key === 'cold') await expect(page.getByText('Khóa học chưa có dữ liệu học tập. Chưa có học viên ghi danh.')).toBeVisible();
    results.push({ name: `${key}-baseline`, expected: item.expected, api: true, ui: true, pass: true });
  });
  test(`${key}: live activity changes Dashboard while prior snapshot remains frozen`, async ({ page, request }) => {
    const item = session.cases[key];
    const response = await request.post(`/__official/activity/${key}`);
    expect(response.status()).toBe(200);
    const result = await response.json();
    expect(result.frozenUnchanged).toBe(true);
    for (const field of Object.keys(metrics)) expect(result.api[field]).toBe(item.afterExpected[field]);
    await dashboard(page, item, item.afterExpected, `${key}-after-activity`, result.api.items);
    results.push({ name: `${key}-after-activity`, expected: item.afterExpected, api: true, db: true, cliFrozen: true, nextSnapshot: true, ui: true, pass: true });
  });
}
