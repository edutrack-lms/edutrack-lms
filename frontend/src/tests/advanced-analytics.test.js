import test from 'node:test';
import assert from 'node:assert/strict';
import { act, deferred, event, loadSource, React, render } from './helpers/render.js';

const fixtures = loadSource('tests/fixtures/sprint7.ts');
const { overviewFixture, videosFixture, quizzesFixture, riskFixture } = fixtures;
const chartMock = { AdvancedBarChart: () => React.createElement('div', { 'data-testid': 'mock-chart' }) };
const client = (overrides = {}) => ({ overview: async () => overviewFixture, videos: async () => videosFixture, quizzes: async () => quizzesFixture, riskStudents: async () => riskFixture, ...overrides });
const realLib = loadSource('lib/advancedAnalytics.ts', { '@/lib/api': { api: {} } });
async function setup(t, component, service = client(), props = { courseId: 'A' }) {
  const exported = loadSource(`components/analytics/${component}.tsx`, {
    '@/lib/advancedAnalytics': { ...realLib, advancedAnalyticsClient: service },
    '@/components/analytics/AdvancedBarChart': chartMock,
  });
  const view = await render(exported[component], props);
  t.after(() => view.unmount());
  return view;
}
const query = (view, id) => view.container.querySelector(`[data-testid="${id}"]`);

test('four clients preserve contract paths, paging/filter and cancellation signal', async () => {
  const reads = [];
  const { advancedAnalyticsClient: apiClient } = loadSource('lib/advancedAnalytics.ts', { '@/lib/api': { api: { get: async (...args) => { reads.push(args); return { data: { ok: true } }; } } } });
  const signal = new AbortController().signal;
  assert.deepEqual(await apiClient.overview('A', signal), { ok: true });
  await apiClient.videos('A', 2, signal);
  await apiClient.quizzes('A', 3, signal);
  await apiClient.riskStudents('A', 4, 'HIGH_RISK', signal);
  assert.deepEqual(reads, [
    ['/courses/A/analytics/overview', { signal }],
    ['/courses/A/analytics/videos', { signal, params: { page: 2, limit: 20 } }],
    ['/courses/A/analytics/quizzes', { signal, params: { page: 3, limit: 20 } }],
    ['/courses/A/risk-students', { signal, params: { page: 4, limit: 20, riskLevel: 'HIGH_RISK' } }],
  ]);
});

test('overview renders server module null/zero and fixed score bins, independent of learner data', async t => {
  const view = await setup(t, 'AdvancedOverviewPanel');
  assert.match(query(view, 'analytics-module-chart').textContent, /Module chưa có bài bắt buộc/);
  assert.match(query(view, 'analytics-module-chart').textContent, /0%/);
  const histogram = query(view, 'analytics-score-histogram');
  assert.match(histogram.textContent, /3 cặp học viên\/quiz/);
  assert.deepEqual([...histogram.querySelectorAll('tbody td')].map(c => c.textContent), ['0', '0', '1', '1', '1']);
  assert.match(histogram.textContent, /\[80, 100\]/);
});

test('empty overview preserves five zero bins and no-submission message', async t => {
  const empty = structuredClone(overviewFixture);
  empty.eligibleStudents = 0; empty.modules = []; empty.scoreHistogram.sampleCount = 0;
  empty.scoreHistogram.bins.forEach(b => { b.count = 0; });
  const view = await setup(t, 'AdvancedOverviewPanel', client({ overview: async () => empty }));
  assert.match(view.container.textContent, /Chưa có bài nộp/);
  assert.match(view.container.textContent, /Khóa học chưa có module/);
  assert.equal(query(view, 'analytics-score-histogram').querySelectorAll('tbody tr').length, 5);
});

test('video exposes session sample, proxy limits and 10 bins; selecting no-sample video preserves null', async t => {
  const view = await setup(t, 'VideoAnalyticsPanel');
  const table = query(view, 'analytics-video-table');
  assert.equal(table.querySelectorAll('tbody [data-video-id]').length, 2);
  assert.match(table.textContent, /55 giây/);
  assert.match(table.textContent, /\[20, 30\)%.*2 phiên.*66.67%/);
  assert.match(view.container.textContent, /tua \(seek\).*phiên chưa kết thúc/);
  assert.equal(query(view, 'analytics-position-chart').querySelectorAll('tbody tr').length, 10);
  await event(table.querySelectorAll('button')[1], 'click');
  assert.match(query(view, 'analytics-position-chart').textContent, /Chưa có mẫu vị trí hợp lệ/);
  assert.match(table.querySelectorAll('tbody tr')[1].textContent, /Chưa có dữ liệu/);
});

test('quiz distinguishes attempts and learners, null and zero, and shows question success without answers', async t => {
  const view = await setup(t, 'QuizAnalyticsPanel');
  const table = query(view, 'analytics-quiz-table');
  assert.equal(table.querySelectorAll('[data-quiz-id]').length, 2);
  assert.match(table.textContent, /3 học viên \/ 5 lượt/);
  assert.match(table.textContent, /40% đúng/);
  assert.match(table.textContent, /Chưa có dữ liệu.*0%.*Chưa có dữ liệu câu hỏi/);
  assert.doesNotMatch(table.textContent, /is_correct|selectedOptionIds/);
});

test('risk trusts server flag for rounded 50 and renders missing quiz and grace honestly', async t => {
  const view = await setup(t, 'RiskStudentsPanel');
  const rows = query(view, 'risk-students-table').querySelectorAll('tbody tr');
  assert.match(rows[1].textContent, /Cảnh báo vừa/);
  assert.match(rows[1].textContent, /50 \/ 100/);
  assert.match(rows[1].textContent, /dưới 50 trước làm tròn/);
  assert.match(rows[2].textContent, /Chưa có cảnh báo/);
  assert.match(rows[2].textContent, /Chưa có bài nộp quiz/);
  assert.doesNotMatch(rows[2].textContent, /0 \/ 100|an toàn/);
  assert.equal(query(view, 'risk-level-filter').options.length, 4);
});

test('risk pagination/filter use server total and full-cohort summary; filter resets page', async t => {
  const reads = [];
  const view = await setup(t, 'RiskStudentsPanel', client({ riskStudents: async (_id, page, riskLevel) => {
    reads.push({ page, riskLevel });
    return { ...riskFixture, page, total: riskLevel === 'ALL' ? 25 : 1, items: riskLevel === 'ALL' ? riskFixture.items : [riskFixture.items[0]] };
  } }));
  const summary = query(view, 'risk-summary').textContent;
  await event(view.container.querySelector('button[aria-label="cảnh báo: trang sau"]'), 'click');
  const select = query(view, 'risk-level-filter'); select.value = 'HIGH_RISK'; await event(select, 'change');
  assert.deepEqual(reads, [{ page: 1, riskLevel: 'ALL' }, { page: 2, riskLevel: 'ALL' }, { page: 1, riskLevel: 'HIGH_RISK' }]);
  assert.equal(query(view, 'risk-summary').textContent, summary);
  assert.equal(query(view, 'risk-students-table').querySelectorAll('tbody tr').length, 1);
});

test('changing course cancels all previous requests and resets page/filter and selected video', async t => {
  const old = deferred(); const signals = []; const reads = [];
  const service = Object.fromEntries(['overview', 'videos', 'quizzes', 'riskStudents'].map(method => [method, (...args) => {
    reads.push([method, ...args.slice(0, -1)]);
    if (args[0] === 'A') { signals.push(args.at(-1)); return old.promise; }
    return Promise.resolve({ ...({ overview: overviewFixture, videos: videosFixture, quizzes: quizzesFixture, riskStudents: riskFixture }[method]), courseId: 'B' });
  }]));
  const view = await setup(t, 'AdvancedAnalytics', service);
  assert.equal(view.container.querySelectorAll('[data-testid="advanced-loading"]').length, 4);
  await view.update({ courseId: 'B' });
  assert.ok(signals.every(s => s.aborted));
  await act(async () => old.resolve({ bad: 'late old response' }));
  assert.ok(query(view, 'risk-students-table'));
  assert.deepEqual(reads.slice(4), [
    ['overview', 'B'], ['videos', 'B', 1], ['quizzes', 'B', 1], ['riskStudents', 'B', 1, 'ALL'],
  ]);
});

test('a disabled panel has its own error/retry and does not remove other panels', async t => {
  let attempts = 0;
  const view = await setup(t, 'AdvancedAnalytics', client({ videos: async () => {
    if (++attempts === 1) throw { response: { status: 503, data: { code: 'ADVANCED_ANALYTICS_DISABLED', message: 'SECRET SQL' } } };
    return videosFixture;
  } }));
  assert.match(query(view, 'advanced-error').textContent, /đang được tắt/);
  assert.doesNotMatch(view.container.textContent, /SECRET SQL/);
  for (const id of ['analytics-module-chart', 'analytics-quiz-table', 'risk-students-table']) assert.ok(query(view, id));
  await event(query(view, 'advanced-retry'), 'click');
  assert.ok(query(view, 'analytics-video-table'));
  assert.equal(query(view, 'advanced-error'), null);
});

for (const status of [401, 403, 404, 500, 503, undefined]) {
  test(`HTTP ${status ?? 'network'} failure is an error, never empty data or leaked detail`, async t => {
    const view = await setup(t, 'RiskStudentsPanel', client({ riskStudents: async () => { throw { response: { status, data: { message: 'SECRET' } } }; } }));
    assert.ok(query(view, 'advanced-error'));
    assert.equal(query(view, 'advanced-empty'), null);
    assert.equal(query(view, 'risk-students-table'), null);
    assert.doesNotMatch(view.container.textContent, /SECRET/);
  });
}

test('out-of-range pages keep previous navigation and video/quiz paging are independent', async t => {
  const reads = [];
  const view = await setup(t, 'AdvancedAnalytics', client({
    videos: async (_id, page) => { reads.push(['video', page]); return { ...videosFixture, page, total: 21, items: page === 1 ? videosFixture.items : [] }; },
    quizzes: async (_id, page) => { reads.push(['quiz', page]); return { ...quizzesFixture, page, total: 21 }; },
  }));
  await event(view.container.querySelector('button[aria-label="video: trang sau"]'), 'click');
  assert.match(view.container.textContent, /Trang hiện tại không có video/);
  assert.equal(query(view, 'analytics-position-chart'), null);
  assert.deepEqual(reads, [['video', 1], ['quiz', 1], ['video', 2]]);
  assert.equal(view.container.querySelector('button[aria-label="video: trang trước"]').disabled, false);
});

test('chart uses null gaps and zero baseline, caps percentages at 100, and cleans up', async t => {
  const instances = [];
  class Chart { static register() {} constructor(_el, config) { this.config = config; instances.push(this); } destroy() { this.destroyed = true; } }
  const { AdvancedBarChart } = loadSource('components/analytics/AdvancedBarChart.tsx', { 'chart.js': { Chart } });
  const view = await render(AdvancedBarChart, { labels: ['none', 'zero', 'full'], values: [null, 0, 100], unit: '%', percent: true });
  t.after(() => view.unmount());
  assert.deepEqual(instances[0].config.data.datasets[0].data, [null, 0, 100]);
  assert.equal(instances[0].config.options.scales.y.max, 100);
  assert.equal(instances[0].config.options.scales.y.beginAtZero, true);
  await view.unmount(); assert.equal(instances[0].destroyed, true);
});

test('late filter response cannot replace the currently selected risk level', async t => {
  const pending = deferred(); let oldSignal;
  const view = await setup(t, 'RiskStudentsPanel', client({ riskStudents: (_id, _page, filter, signal) => {
    if (filter === 'HIGH_RISK') { oldSignal = signal; return pending.promise; }
    return Promise.resolve({ ...riskFixture, items: filter === 'ALL' ? riskFixture.items : [riskFixture.items[2]] });
  } }));
  const select = query(view, 'risk-level-filter');
  select.value = 'HIGH_RISK'; await event(select, 'change');
  select.value = 'ON_TRACK'; await event(select, 'change');
  assert.ok(oldSignal.aborted);
  await act(async () => pending.resolve({ ...riskFixture, items: [riskFixture.items[0]] }));
  assert.match(query(view, 'risk-students-table').textContent, /Học viên chưa nộp quiz/);
  assert.doesNotMatch(query(view, 'risk-students-table').textContent, /Học viên mẫu A/);
});

test('empty risk filter keeps full summary instead of treating the cohort as empty', async t => {
  const view = await setup(t, 'RiskStudentsPanel', client({ riskStudents: async () => ({ ...riskFixture, items: [], total: 0 }) }));
  assert.match(query(view, 'advanced-empty').textContent, /mức cảnh báo đã chọn/);
  assert.match(query(view, 'risk-summary').textContent, /Đang học3/);
});

test('render failure is contained to its panel and retry can recover', async t => {
  let attempts = 0;
  const previous = console.error; console.error = () => {};
  try {
    const view = await setup(t, 'AdvancedAnalytics', client({ overview: async () => ++attempts === 1 ? {} : overviewFixture }));
    assert.ok(query(view, 'advanced-error'));
    assert.ok(query(view, 'risk-students-table'));
    await event(query(view, 'advanced-retry'), 'click');
    assert.ok(query(view, 'analytics-module-chart'));
  } finally { console.error = previous; }
});

test('dashboard keeps six S6 KPIs during panel failures, and learner paging/search never refetch aggregates', async t => {
  const reads = [];
  const base = { courseId: 'A', totalStudents: 21, submittedStudentQuizPairs: 3, averageScore: 66.67, passRate: 66.67, completionRate: 33.33, totalWatchTime: 55, items: [], page: 1, limit: 20, total: 21 };
  const { InstructorDashboard } = loadSource('pages/instructor/InstructorDashboard.tsx', {
    '@/lib/api': { api: { get: async (url, config) => {
      reads.push(url);
      if (url === '/courses') return { data: { items: [{ id: 'A', instructorId: 'owner', title: 'Khóa A' }], total: 1 } };
      if (url.endsWith('/analytics/overview')) return { data: overviewFixture };
      if (url.endsWith('/analytics/videos')) throw { response: { status: 503, data: { code: 'ADVANCED_ANALYTICS_DISABLED' } } };
      if (url.endsWith('/analytics/quizzes')) return { data: quizzesFixture };
      if (url.endsWith('/risk-students')) return { data: riskFixture };
      return { data: { ...base, page: config.params.page } };
    } } },
    '@/store/authStore': { useAuthStore: () => ({ user: { id: 'owner', role: 'instructor' } }) },
    '@/components/analytics/AdvancedBarChart': chartMock,
    '@/components/analytics/ProgressChart': { __esModule: true, default: () => null },
  });
  const view = await render(InstructorDashboard); t.after(() => view.unmount());
  assert.equal(query(view, 'instructor-analytics-metrics').children.length, 6);
  assert.ok(query(view, 'advanced-error'));
  assert.equal(view.container.querySelector('[data-testid$="-pending"]'), null);
  const overview = query(view, 'analytics-module-chart').textContent;
  const summary = query(view, 'risk-summary').textContent;
  await act(async () => {
    const input = view.container.querySelector('input');
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, 'other');
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  await event(view.container.querySelector('button[aria-label="Trang sau"]'), 'click');
  assert.equal(query(view, 'analytics-module-chart').textContent, overview);
  assert.equal(query(view, 'risk-summary').textContent, summary);
  for (const endpoint of ['analytics/overview', 'analytics/videos', 'analytics/quizzes', 'risk-students']) assert.equal(reads.filter(u => u.endsWith(endpoint)).length, 1);
});
