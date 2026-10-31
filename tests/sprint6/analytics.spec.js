import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs/promises';

const output = path.resolve(import.meta.dirname, '../../docs/evidence/sprint6-analytics');
const user = { id: 'fixture-instructor', role: 'instructor', name: 'An (fixture)', email: 'fixture@example.test' };
const courses = ['A', 'B'].map(id => ({ id, title: `Khóa ${id} — dữ liệu minh họa`, instructorId: user.id }));
const progress = [0, 0.01, 25, 25.01, 50, 50.01, 75, 75.01, 100, 100];
const items = progress.map((percent, index) => ({
  studentId: `fixture-${index}`, name: `Học viên minh họa ${index + 1}`,
  courseProgress: { percent, completed: percent === 100, requiredLessons: 10000, completedLessons: Math.round(percent * 100) },
  averageScore: index === 0 ? null : index === 1 ? 0 : 80,
  passRate: index === 0 ? null : index === 1 ? 0 : 100,
  submittedStudentQuizPairs: index === 0 ? 0 : 1,
}));
const summary = { courseId: 'A', totalStudents: 41, total: 41, submittedStudentQuizPairs: 12, averageScore: 73.15, passRate: 66.67, completionRate: 42, totalWatchTime: 120.25, page: 1, limit: 20, items };

async function installFixture(page, scenario = 'normal', role = 'instructor') {
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
  await page.addInitScript(() => localStorage.setItem('auth-storage', JSON.stringify({ state: { token: 'fixture-token-not-a-real-credential', refreshToken: null }, version: 0 })));
  // Abort every remote request except our intercepted contract fixtures.
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/v1/')) {
      const resource = url.pathname.slice('/api/v1'.length);
      if (resource === '/auth/me') return route.fulfill({ json: { ...user, role } });
      if (resource === '/courses') {
        if (scenario === 'course-error') return route.fulfill({ status: 503, json: { message: 'fixture outage' } });
        return route.fulfill({ json: { items: scenario === 'no-courses' ? [] : courses, total: scenario === 'no-courses' ? 0 : courses.length } });
      }
      if (resource.endsWith('/analytics')) {
        if (scenario === 'loading') return; // Intentionally pending until page closes.
        if (scenario === 'analytics-error') return route.fulfill({ status: 503, json: { message: 'fixture outage' } });
        const currentPage = Number(url.searchParams.get('page'));
        const empty = scenario === 'empty';
        return route.fulfill({ json: {
          ...summary, courseId: resource.includes('/B/') ? 'B' : 'A', page: currentPage,
          ...(empty ? { totalStudents: 0, total: 0, submittedStudentQuizPairs: 0, averageScore: null, passRate: null, completionRate: null, totalWatchTime: null } : {}),
          items: empty || currentPage > 1 ? [] : items,
        } });
      }
      return route.abort();
    }
    if (url.origin !== 'http://127.0.0.1:5186') return route.abort();
    return route.continue();
  });
  await page.goto(`/${role}/dashboard`);
  return failures;
}
async function evidence(page, name) {
  await fs.mkdir(output, { recursive: true });
  await page.evaluate(() => {
    if (document.getElementById('fixture-evidence-banner')) return;
    const banner = document.createElement('div');
    banner.id = 'fixture-evidence-banner';
    banner.textContent = 'KIỂM THỬ UI · DỮ LIỆU MINH HỌA (FIXTURE) · KHÔNG PHẢI DỮ LIỆU API THẬT';
    banner.style.cssText = 'padding:12px;background:#fef3c7;color:#713f12;font:700 13px sans-serif;text-align:center;';
    document.body.prepend(banner);
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: true });
}

for (const width of [1440, 768, 375]) {
  test(`dashboard at ${width}px: real Chart.js, page scope, filtering and pagination`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    const failures = await installFixture(page);
    await expect(page.getByTestId('instructor-analytics-metrics')).toContainText('73.15 / 100');
    await expect(page.getByTestId('analytics-completion-rate')).toContainText('42%');
    await expect(page.getByTestId('analytics-total-watch-time')).toContainText('120.25 giây');
    for (const id of ['score-distribution', 'module-progress']) {
      await expect(page.getByTestId(`analytics-${id}-pending`)).toContainText('Chưa có dữ liệu');
    }
    await expect(page.locator('canvas')).toBeVisible();
    await expect(page.locator('canvas')).toHaveAttribute('width', /[1-9]/);
    await page.getByLabel('Khóa học đã xuất bản').selectOption('A');
    await expect(page.getByTestId('instructor-analytics-metrics')).toContainText('73.15 / 100');
    await expect(page.getByRole('table').first()).toContainText('>0–25%');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const before = await page.getByRole('table').first().innerText();
    await page.getByLabel('Lọc tên trong trang hiện tại').fill('không khớp');
    await expect(page.getByText('Không có học viên khớp tên trong trang hiện tại.')).toBeVisible();
    expect(await page.getByRole('table').first().innerText()).toBe(before);
    await expect(page.getByTestId('analytics-completion-rate')).toContainText('42%');
    await expect(page.getByTestId('analytics-total-watch-time')).toContainText('120.25 giây');
    await page.getByLabel('Lọc tên trong trang hiện tại').fill('');
    await evidence(page, `normal-${width}`);
    await page.getByRole('button', { name: 'Trang sau' }).click();
    await expect(page.getByText('Trang hiện tại không có học viên. Hãy chuyển về trang trước.')).toBeVisible();
    await expect(page.getByTestId('instructor-analytics-metrics')).toContainText('73.15 / 100');
    await expect(page.getByTestId('analytics-completion-rate')).toContainText('42%');
    await expect(page.getByTestId('analytics-total-watch-time')).toContainText('120.25 giây');
    await page.getByLabel('Khóa học đã xuất bản').selectOption('B');
    await expect(page.getByText('Trang 1: 10 / 41 học viên. Không đại diện', { exact: false })).toBeVisible();
    expect(failures).toEqual([]);
  });
}

for (const [scenario, text] of [
  ['empty', 'Khóa học chưa có dữ liệu học tập.'],
  ['no-courses', 'Chưa có khóa học đã xuất bản để xem thống kê.'],
  ['loading', 'Đang tổng hợp số liệu thống kê...'],
  ['course-error', 'Không thể tải danh sách khóa học.'],
  ['analytics-error', 'Không thể tải thống kê khóa học.'],
]) {
  test(`dashboard state: ${scenario}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 850 });
    const failures = await installFixture(page, scenario);
    await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
    if (scenario === 'empty') {
      await expect(page.getByTestId('instructor-analytics-metrics')).toContainText('Chưa có dữ liệu');
      await expect(page.locator('canvas')).toHaveCount(0);
    }
    if (scenario === 'loading') {
      await expect(page.getByTestId('analytics-loading')).toHaveAttribute('aria-busy', 'true');
    }
    await evidence(page, scenario);
    if (scenario.endsWith('error')) {
      await page.getByRole('button', { name: 'Thử lại' }).click();
      await expect(page.getByRole('alert')).toContainText(text);
    }
    expect(failures).toEqual([]);
  });
}

test('admin dashboard shares the real chart UI', async ({ page }) => {
  const failures = await installFixture(page, 'normal', 'admin');
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByTestId('instructor-analytics-metrics')).toContainText('66.67%');
  expect(failures).toEqual([]);
});
