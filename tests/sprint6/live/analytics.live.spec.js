import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

const output = path.resolve(import.meta.dirname, '../../../docs/evidence/sprint6-analytics/live-api');
const metricIds = {
  totalStudents: 'total-students', submittedStudentQuizPairs: 'submitted-pairs',
  averageScore: 'average-score', passRate: 'pass-rate',
  completionRate: 'completion-rate', totalWatchTime: 'total-watch-time',
};
const units = { averageScore: ' / 100', passRate: '%', completionRate: '%', totalWatchTime: ' giây' };
let session;
test.beforeAll(async () => { session = JSON.parse(await fs.readFile(process.env.S6_SESSION_FILE, 'utf8')); });

async function open(page, courseId) {
  await page.addInitScript(token => localStorage.setItem('auth-storage', JSON.stringify({
    state: { token, refreshToken: null }, version: 0,
  })), session.token);
  await page.goto('/instructor/dashboard');
  await page.getByLabel('Khóa học đã xuất bản').selectOption(courseId);
  await expect(page.getByTestId('instructor-analytics-metrics')).toBeVisible();
}
async function assertMetrics(page, expected) {
  for (const [field, id] of Object.entries(metricIds)) {
    await expect(page.getByTestId(`analytics-${id}`).locator('p').first()).toHaveText(
      expected[field] == null ? 'Chưa có dữ liệu' : `${expected[field]}${units[field] || ''}`
    );
  }
}
async function screenshot(page, name) {
  await fs.mkdir(output, { recursive: true });
  await page.evaluate(() => {
    const banner = document.createElement('div');
    banner.textContent = 'API THẬT #139 · POSTGRESQL TEST LOCAL · TECHNICAL FIXTURE #142 · WATCH COUNTER SEED, CHƯA KIỂM THỬ VIDEO TRACKING';
    banner.style.cssText = 'padding:12px;background:#dbeafe;color:#1e3a8a;font:700 13px sans-serif;text-align:center';
    document.body.prepend(banner);
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: true });
}

test('three technical datasets: real API matches expected and UI, independent of page and name filter', async ({ page, request }) => {
  const results = [];
  for (const scenario of session.cases) {
    const pages = [];
    for (const pageNumber of [1, 2, 99]) {
      const response = await request.get(`/api/v1/courses/${scenario.courseId}/analytics?page=${pageNumber}&limit=1`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      expect(response.status()).toBe(200);
      const data = await response.json();
      for (const field of Object.keys(metricIds)) expect(data[field]).toBe(scenario.initialSyntheticExpected[field]);
      if (pageNumber === 99) expect(data.items).toHaveLength(0);
      pages.push({ page: pageNumber, items: data.items.length });
    }
    await open(page, scenario.courseId);
    await assertMetrics(page, scenario.initialSyntheticExpected);
    if (scenario.initialSyntheticExpected.totalStudents) {
      await page.getByLabel('Lọc tên trong trang hiện tại').fill('không khớp');
      await assertMetrics(page, scenario.initialSyntheticExpected);
      await expect(page.getByText('Không có học viên khớp tên trong trang hiện tại.')).toBeVisible();
      await page.getByLabel('Lọc tên trong trang hiện tại').fill('');
      await expect(page.locator('canvas')).toBeVisible();
    } else {
      await expect(page.getByTestId('analytics-course-empty')).toBeVisible();
    }
    const name = scenario.title.includes('Cold-start') ? 'cold-start' : scenario.title.includes('In-progress') ? 'in-progress' : 'benchmark';
    await screenshot(page, name);
    results.push({ scenario: name, expected: scenario.initialSyntheticExpected, pages, apiAndUiMatched: true });
  }
  await fs.writeFile(path.join(output, 'comparison.json'), JSON.stringify({
    source: 'Real #139 API, #142 migration and synthetic DB fixture; not official PO expected or real video telemetry',
    results,
  }, null, 2) + '\n');
});

test('a recorded zero watch counter stays zero through real API and UI', async ({ page, request }) => {
  // Only this suite's isolated schema in the explicit local database is changed.
  const connectionString = process.env.S6_TEST_DATABASE_URL;
  const url = new URL(connectionString);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.search || url.pathname !== '/an_sprint6_test' || !/^an_s6_ui_\d+$/.test(session.schema)) {
    throw new Error('Refusing a non-local test database/schema.');
  }
  const db = new pg.Client({ connectionString, options: `-c search_path=${session.schema},public` });
  await db.connect();
  try { await db.query('UPDATE watch_sessions SET session_watch_seconds=0 WHERE session_watch_seconds IS NOT NULL'); }
  finally { await db.end(); }
  const scenario = session.cases.find(c => c.title.includes('Benchmark'));
  const response = await request.get(`/api/v1/courses/${scenario.courseId}/analytics`, { headers: { Authorization: `Bearer ${session.token}` } });
  expect(response.status()).toBe(200);
  expect((await response.json()).totalWatchTime).toBe(0);
  await open(page, scenario.courseId);
  await assertMetrics(page, { ...scenario.initialSyntheticExpected, totalWatchTime: 0 });
  await screenshot(page, 'zero-watch-time');
});
