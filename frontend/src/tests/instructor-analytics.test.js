import test from 'node:test';
import assert from 'node:assert/strict';
import { act, deferred, event, loadSource, React, render } from './helpers/render.js';

const student = (percent, overrides = {}) => ({
  studentId: `student-${percent}`, name: `Học viên ${percent}`,
  courseProgress: { requiredLessons: 100, completedLessons: percent, percent, completed: percent === 100 },
  submittedStudentQuizPairs: 0, averageScore: null, passRate: null, ...overrides,
});
const course = (id = 'A', instructorId = 'owner') => ({ id, instructorId, title: `Khóa ${id}` });
const analytics = (overrides = {}) => ({
  courseId: 'A', totalStudents: 41, submittedStudentQuizPairs: 12,
  completionRate: 42, totalWatchTime: 120.25,
  averageScore: 73.15, passRate: 66.67, items: [student(25)], page: 1, limit: 20, total: 41, ...overrides,
});
const chartMock = { __esModule: true, default: () => React.createElement('div', { 'data-testid': 'chart' }) };
const { formatAnalyticsMetric, progressDistribution } = loadSource('lib/analytics.ts');

async function setup(t, api, user = { id: 'owner', role: 'instructor' }) {
  const { InstructorDashboard } = loadSource('pages/instructor/InstructorDashboard.tsx', {
    '@/lib/api': { api },
    '@/store/authStore': { useAuthStore: () => ({ user }) },
    '@/components/analytics/ProgressChart': chartMock,
  });
  const view = await render(InstructorDashboard);
  t.after(() => view.unmount());
  return view;
}
const successApi = (data = analytics()) => ({ get: async url => ({ data: url === '/courses' ? { items: [course()], total: 1 } : data }) });
const click = (view, label) => event(view.container.querySelector(`button[aria-label="${label}"]`), 'click');
async function search(view, value) {
  await act(async () => {
    const input = view.container.querySelector('input');
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}

test('missing metrics use explicit text while zero retains its unit', () => {
  assert.equal(formatAnalyticsMetric(null, '%'), 'Chưa có dữ liệu');
  assert.equal(formatAnalyticsMetric(undefined), 'Chưa có dữ liệu');
  assert.equal(formatAnalyticsMetric(0, '%'), '0%');
  assert.equal(formatAnalyticsMetric(0, ' / 100'), '0 / 100');
});

for (const [state, value, expected] of [
  ['absent', undefined, ['Chưa có dữ liệu', 'Chưa có dữ liệu']],
  ['null', null, ['Chưa có dữ liệu', 'Chưa có dữ liệu']],
  ['zero', 0, ['0%', '0 giây']],
  ['positive', 42.25, ['42.25%', '42.25 giây']],
]) {
  test(`completion and recorded watch time render ${state} DTO values with units`, async t => {
    const data = analytics({ completionRate: value, totalWatchTime: value });
    if (state === 'absent') { delete data.completionRate; delete data.totalWatchTime; }
    const view = await setup(t, successApi(data));
    for (const [index, id] of ['completion-rate', 'total-watch-time'].entries()) {
      const card = view.container.querySelector(`[data-testid="analytics-${id}"]`);
      assert.equal(card.querySelector('p').textContent, expected[index]);
    }
    assert.match(view.container.textContent, /Thời gian xem đã ghi nhận/);
  });
}

test('score and module series have separate pending frames without fabricated chart data', async t => {
  const view = await setup(t, successApi());
  for (const id of ['score-distribution', 'module-progress']) {
    const frame = view.container.querySelector(`[data-testid="analytics-${id}-pending"]`);
    assert.match(frame.textContent, /Chưa có dữ liệu/);
    assert.match(frame.textContent, /Chờ cấu hình dữ liệu chuỗi/);
    assert.equal(frame.querySelector('canvas'), null);
  }
  assert.doesNotMatch(view.container.textContent, /drop-off/i);
});

test('switching courses replaces completion and watch metrics with the new API response', async t => {
  const view = await setup(t, { get: async url => ({ data: url === '/courses'
    ? { items: [course(), course('B')], total: 2 }
    : analytics(url.includes('/B/') ? { courseId: 'B', completionRate: 0, totalWatchTime: null } : {}) }) });
  const select = view.container.querySelector('select');
  select.value = 'B';
  await event(select, 'change');
  assert.equal(view.container.querySelector('[data-testid="analytics-completion-rate"] p').textContent, '0%');
  assert.equal(view.container.querySelector('[data-testid="analytics-total-watch-time"] p').textContent, 'Chưa có dữ liệu');
});

test('progress buckets cover decimal boundaries and keep missing progress separate from zero', () => {
  const items = [0, 0.01, 25, 25.01, 50, 50.01, 75, 75.01, 100].map(p => student(p));
  items.push(student(null, { courseProgress: null }));
  const buckets = progressDistribution(items);
  assert.deepEqual(buckets.map(b => b.count), [1, 2, 2, 2, 2, 1]);
  assert.equal(buckets.reduce((sum, b) => sum + b.count, 0), items.length);
  assert.deepEqual(progressDistribution([]).map(b => b.count), [0, 0, 0, 0, 0, 0]);
});

test('rendered headline metrics use whole-course API values even with one student on the page', async t => {
  const view = await setup(t, successApi());
  const metrics = view.container.querySelector('[data-testid="instructor-analytics-metrics"]');
  for (const value of ['41', '12', '73.15 / 100', '66.67%', '42%', '120.25 giây']) assert.ok(metrics.textContent.includes(value));
  assert.match(view.container.textContent, /Trang 1: 1 \/ 41 học viên/);
  const distribution = view.container.querySelector('table');
  assert.deepEqual([...distribution.querySelectorAll('tbody td')].map(td => td.textContent), ['0', '1', '0', '0', '0']);
  const row = view.container.querySelectorAll('table')[1].querySelector('tbody tr');
  assert.match(row.textContent, /Chưa có dữ liệu/);
});

test('rendered zero scores and rates are not replaced by a missing-data label', async t => {
  const view = await setup(t, successApi(analytics({ averageScore: 0, passRate: 0, items: [student(0, { averageScore: 0, passRate: 0 })] })));
  assert.match(view.container.querySelector('[data-testid="instructor-analytics-metrics"]').textContent, /0 \/ 100.*0%/);
  assert.equal(view.container.querySelectorAll('table')[1].querySelector('tbody tr').textContent.includes('Chưa có dữ liệu'), false);
});

test('no enrollments renders zero counts, explicit missing metrics and no chart', async t => {
  const view = await setup(t, successApi(analytics({ totalStudents: 0, total: 0, submittedStudentQuizPairs: 0, averageScore: null, passRate: null, completionRate: null, totalWatchTime: null, items: [] })));
  const metrics = view.container.querySelector('[data-testid="instructor-analytics-metrics"]');
  assert.equal(metrics.textContent.match(/Chưa có dữ liệu/g).length, 4);
  assert.match(view.container.textContent, /Khóa học chưa có dữ liệu học tập/);
  assert.match(view.container.textContent, /Chưa có dữ liệu tiến độ ở trang này/);
  assert.equal(view.container.querySelector('[data-testid="chart"]'), null);
});

test('filtering names changes only table rows, never metrics or distribution; next page resets filter', async t => {
  const requests = [];
  const view = await setup(t, { get: async (url, config) => {
    requests.push({ url, page: config.params.page, limit: config.params.limit });
    return { data: url === '/courses' ? { items: [course()], total: 1 } : analytics({ page: config.params.page }) };
  } });
  const metrics = view.container.querySelector('[data-testid="instructor-analytics-metrics"]').textContent;
  const distribution = view.container.querySelector('table').textContent;
  await search(view, 'không khớp');
  assert.match(view.container.textContent, /Không có học viên khớp tên trong trang hiện tại/);
  assert.equal(view.container.querySelector('[data-testid="instructor-analytics-metrics"]').textContent, metrics);
  assert.equal(view.container.querySelector('table').textContent, distribution);
  await click(view, 'Trang sau');
  assert.deepEqual(requests.at(-1), { url: '/courses/A/analytics', page: 2, limit: 20 });
  assert.equal(view.container.querySelector('input').value, '');
  assert.match(view.container.textContent, /Trang 2: 1 \/ 41 học viên/);
  assert.equal(view.container.querySelector('[data-testid="instructor-analytics-metrics"]').textContent, metrics);
});

test('empty later page keeps whole-course metrics and allows returning to previous page', async t => {
  const view = await setup(t, { get: async (url, config) => ({ data: url === '/courses' ? { items: [course()], total: 1 } : analytics({ page: config.params.page, items: config.params.page === 1 ? [student(25)] : [] }) }) });
  await click(view, 'Trang sau');
  assert.match(view.container.textContent, /Trang hiện tại không có học viên/);
  assert.match(view.container.querySelector('[data-testid="instructor-analytics-metrics"]').textContent, /73.15 \/ 100/);
  assert.match(view.container.querySelector('[data-testid="analytics-completion-rate"]').textContent, /42%/);
  assert.match(view.container.querySelector('[data-testid="analytics-total-watch-time"]').textContent, /120.25 giây/);
  assert.equal(view.container.querySelector('button[aria-label="Trang trước"]').disabled, false);
  await click(view, 'Trang trước');
  assert.match(view.container.textContent, /Học viên 25/);
});

test('course-list error has retry; retry can resolve to no published courses', async t => {
  let attempts = 0;
  const view = await setup(t, { get: async () => { if (++attempts === 1) throw new Error('private details'); return { data: { items: [], total: 0 } }; } });
  assert.match(view.container.querySelector('[role="alert"]').textContent, /Không thể tải danh sách khóa học/);
  assert.doesNotMatch(view.container.textContent, /private details/);
  await event(view.container.querySelector('button'), 'click');
  assert.match(view.container.textContent, /Chưa có khóa học đã xuất bản/);
});

test('analytics loading, error and retry never render stale metrics', async t => {
  const pending = deferred();
  let attempts = 0;
  const view = await setup(t, { get: url => url === '/courses' ? Promise.resolve({ data: { items: [course()], total: 1 } }) : ++attempts === 1 ? pending.promise : Promise.resolve({ data: analytics() }) });
  assert.match(view.container.textContent, /Đang tổng hợp số liệu/);
  assert.equal(view.container.querySelector('[data-testid="analytics-loading"]').getAttribute('aria-busy'), 'true');
  assert.equal(view.container.querySelectorAll('[data-testid="analytics-loading"] [aria-hidden="true"] .border').length, 6);
  await act(async () => pending.reject(new Error('failed')));
  assert.match(view.container.textContent, /Không thể tải thống kê khóa học/);
  assert.equal(view.container.querySelector('[data-testid="instructor-analytics-metrics"]'), null);
  await event(view.container.querySelector('button'), 'click');
  assert.match(view.container.textContent, /73.15 \/ 100/);
});

test('late response for course A is aborted and cannot overwrite course B', async t => {
  const pending = deferred();
  let oldSignal;
  const view = await setup(t, { get: (url, config) => {
    if (url === '/courses') return Promise.resolve({ data: { items: [course(), course('B')], total: 2 } });
    if (url.includes('/A/')) { oldSignal = config.signal; return pending.promise; }
    return Promise.resolve({ data: analytics({ courseId: 'B', averageScore: 21 }) });
  } });
  const select = view.container.querySelector('select');
  select.value = 'B';
  await event(select, 'change');
  assert.equal(oldSignal.aborted, true);
  await act(async () => pending.resolve({ data: analytics() }));
  assert.match(view.container.querySelector('[data-testid="instructor-analytics-metrics"]').textContent, /21 \/ 100/);
  assert.doesNotMatch(view.container.textContent, /73.15/);
});

test('published catalog is fully paginated and filtered by instructor; admin sees other instructors', async t => {
  for (const role of ['instructor', 'admin']) {
    const reads = [];
    const view = await setup(t, { get: async (url, config) => {
      reads.push([url, config.params.page]);
      return { data: url !== '/courses' ? analytics() : config.params.page === 1 ? { items: [course('other', 'other')], total: 101 } : { items: [course()], total: 101 } };
    } }, { id: 'owner', role });
    assert.deepEqual([...view.container.querySelectorAll('option')].map(o => o.value), role === 'admin' ? ['other', 'A'] : ['A']);
    assert.ok(reads.some(([url, page]) => url === '/courses' && page === 2));
    await view.unmount();
  }
});

test('course loading is announced before empty catalog resolves', async t => {
  const pending = deferred();
  const view = await setup(t, { get: () => pending.promise });
  assert.match(view.container.querySelector('[role="status"]').textContent, /Đang tải danh sách khóa học/);
  assert.ok(view.container.querySelector('[data-testid="analytics-loading"] [aria-hidden="true"]'));
  assert.equal(view.container.querySelector('select'), null);
  await act(async () => pending.resolve({ data: { items: [], total: 0 } }));
  assert.match(view.container.textContent, /Chưa có khóa học đã xuất bản/);
});

test('real chart component preserves raw counts, starts scale at zero and destroys obsolete instances', async t => {
  const instances = [];
  class Chart {
    static register() {}
    constructor(_canvas, config) { this.config = config; this.destroyed = false; instances.push(this); }
    destroy() { this.destroyed = true; }
  }
  const { default: ProgressChart } = loadSource('components/analytics/ProgressChart.tsx', { 'chart.js': { Chart } });
  const buckets = [{ label: '0%', count: 0 }, { label: '>0–25%', count: 3 }];
  const view = await render(ProgressChart, { buckets });
  t.after(() => view.unmount());
  assert.deepEqual(instances[0].config.data.datasets[0].data, [0, 3]);
  assert.equal(instances[0].config.options.scales.x.beginAtZero, true);
  assert.equal(instances[0].config.options.responsive, true);
  await view.update({ buckets: [{ label: '0%', count: 1 }] });
  assert.equal(instances[0].destroyed, true);
  assert.deepEqual(instances[1].config.data.datasets[0].data, [1]);
  await view.unmount();
  assert.equal(instances[1].destroyed, true);
});

test('chart failure retains metrics and the accessible source table', async t => {
  const { AnalyticsOverview } = loadSource('components/analytics/AnalyticsOverview.tsx', {
    '@/components/analytics/ProgressChart': { __esModule: true, default: () => { throw new Error('chart unavailable'); } },
  });
  const previous = console.error;
  console.error = () => {};
  try {
    const view = await render(AnalyticsOverview, { analytics: analytics() });
    t.after(() => view.unmount());
    assert.match(view.container.textContent, /Không thể hiển thị biểu đồ/);
    assert.match(view.container.querySelector('[data-testid="instructor-analytics-metrics"]').textContent, /73.15 \/ 100/);
    assert.equal(view.container.querySelectorAll('table tbody tr').length, 5);
  } finally { console.error = previous; }
});

test('selecting the current course keeps loaded analytics and does not send a redundant request', async t => {
  let analyticsReads = 0;
  const view = await setup(t, { get: async url => {
    if (url === '/courses') return { data: { items: [course()], total: 1 } };
    analyticsReads++;
    return { data: analytics() };
  } });
  const before = view.container.querySelector('[data-testid="instructor-analytics-metrics"]').textContent;
  await event(view.container.querySelector('select'), 'change');
  assert.equal(view.container.querySelector('[data-testid="instructor-analytics-metrics"]').textContent, before);
  assert.equal(analyticsReads, 1);
});
