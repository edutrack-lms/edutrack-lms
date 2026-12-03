import test from 'node:test';
import assert from 'node:assert/strict';
import { React, event, loadSource, render } from './helpers/render.js';

const link = ({ to, children, ...props }) => React.createElement('a', { ...props, href: to }, children);
const auth = user => ({ useAuthStore: select => select({ user }) });
const item = (id, owner = 'owner') => ({ id, title: `Khóa học ${id}`, description: 'Nội dung học tập', instructorId: owner, category: 'Web Dev' });

test('landing uses server total rather than visible-card count and links to real course IDs', async t => {
  const reads = [];
  const { Home } = loadSource('pages/Home.tsx', {
    'react-router-dom': { Link: link },
    '@/store/authStore': auth(null),
    '@/lib/api': { api: { get: async (url, config) => {
      reads.push({ url, config });
      return { data: { items: [item('one'), item('two')], total: 21 } };
    } } },
  });
  const view = await render(Home);
  t.after(() => view.unmount());
  assert.equal(reads.length, 1);
  assert.equal(reads[0].url, '/courses');
  assert.deepEqual(reads[0].config.params, { page: 1, limit: 6 });
  assert.equal(view.container.querySelector('.learning-principles strong').textContent, '21');
  assert.equal(view.container.querySelectorAll('article').length, 2);
  assert.deepEqual([...view.container.querySelectorAll('.course-detail-link')].map(a => a.getAttribute('href')), ['/courses/one', '/courses/two']);
  await view.unmount();
  assert.equal(reads[0].config.signal.aborted, true);
});

test('landing API failure stays explicit and never becomes a fabricated empty catalog', async t => {
  const { Home } = loadSource('pages/Home.tsx', {
    'react-router-dom': { Link: link },
    '@/store/authStore': auth(null),
    '@/lib/api': { api: { get: async () => { throw new Error('private connection detail'); } } },
  });
  const view = await render(Home);
  t.after(() => view.unmount());
  assert.match(view.container.querySelector('[role="alert"]').textContent, /Chưa tải được thư viện/);
  assert.equal(view.container.querySelector('.learning-principles strong').textContent, '—');
  assert.equal(view.container.querySelectorAll('article').length, 0);
  assert.doesNotMatch(view.container.textContent, /private connection detail/);
});

test('teaching list reads all published pages, filters the authenticated owner and preserves editor IDs', async t => {
  const first = Array.from({ length: 100 }, (_, i) => item(`foreign-${i}`, 'another-owner'));
  first[0] = item('owned-first');
  const calls = [];
  const { InstructorCourses } = loadSource('pages/instructor/InstructorCourses.tsx', {
    'react-router-dom': { Link: link },
    '@/store/authStore': auth({ id: 'owner', role: 'instructor' }),
    '@/lib/api': { api: { get: async (url, config) => {
      calls.push({ url, config });
      return { data: { items: config.params.page === 1 ? first : [item('owned-last'), item('foreign-last', 'another-owner')], total: 102 } };
    } } },
  });
  const view = await render(InstructorCourses);
  t.after(() => view.unmount());
  assert.deepEqual(calls.map(c => [c.url, c.config.params.page, c.config.params.limit]), [['/courses', 1, 100], ['/courses', 2, 100]]);
  assert.equal(view.container.querySelectorAll('article').length, 2);
  assert.match(view.container.textContent, /owned-first/);
  assert.match(view.container.textContent, /owned-last/);
  assert.doesNotMatch(view.container.textContent, /foreign-/);
  assert.deepEqual([...view.container.querySelectorAll('.teaching-actions a:last-child')].map(a => a.getAttribute('href')), ['/instructor/courses/owned-first/edit', '/instructor/courses/owned-last/edit']);
  await view.unmount();
  assert.ok(calls.every(c => c.config.signal.aborted));
});

test('teaching catalog failure can retry to a genuine empty state', async t => {
  let reads = 0;
  const { InstructorCourses } = loadSource('pages/instructor/InstructorCourses.tsx', {
    'react-router-dom': { Link: link },
    '@/store/authStore': auth({ id: 'owner', role: 'instructor' }),
    '@/lib/api': { api: { get: async () => {
      if (++reads === 1) throw new Error('API unavailable');
      return { data: { items: [], total: 0 } };
    } } },
  });
  const view = await render(InstructorCourses);
  t.after(() => view.unmount());
  assert.match(view.container.querySelector('[role="alert"]').textContent, /Chưa tải được/);
  await event(view.container.querySelector('button'), 'click');
  assert.equal(reads, 2);
  assert.equal(view.container.querySelector('[role="alert"]'), null);
  assert.match(view.container.textContent, /chưa có khóa học đã xuất bản/);
});
