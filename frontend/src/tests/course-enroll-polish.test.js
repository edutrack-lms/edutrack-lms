import test from 'node:test';
import assert from 'node:assert/strict';
import { act, apiError, deferred, event, loadSource, React, render } from './helpers/render.js';

const course = (id = 'A', isEnrolled = false) => ({ id, title: 'Khóa học ' + id, description: '', instructorId: 'owner', isEnrolled, modules: [] });
async function setup(t, api, user = { id: 'student', role: 'student' }) {
  let id = 'A';
  const navigations = [];
  const { CourseDetail } = loadSource('pages/courses/CourseDetail.tsx', {
    '@/lib/api': { api }, '@/store/authStore': { useAuthStore: () => ({ user }) },
    'react-router-dom': { Link: ({ children, to }) => React.createElement('a', { href: to }, children), useParams: () => ({ id }), useNavigate: () => (...args) => navigations.push(args) },
    '@/components/ui/button': { Button: ({ children, ...props }) => React.createElement('button', props, children) },
  });
  const view = await render(CourseDetail);
  t.after(() => view.unmount());
  return { ...view, navigations, click: () => event(view.container.querySelector('button'), 'click'),
    async navigate(next) { id = next; await view.update(); } };
}

test('enrollment API failure is visible and the same action can retry successfully', async t => {
  let posts = 0, enrolled = false;
  const view = await setup(t, { get: async () => ({ data: course('A', enrolled) }), post: async () => {
    posts++; if (posts === 1) throw { ...apiError(500), response: { status: 500, data: { message: 'private DB detail' } } };
    enrolled = true; return { status: 201 };
  } });
  await view.click();
  assert.match(view.container.querySelector('[role="alert"]').textContent, /Không thể đăng ký/);
  assert.doesNotMatch(view.container.textContent, /private DB detail/);
  await view.click();
  assert.equal(posts, 2);
  assert.match(view.container.textContent, /ĐÃ ĐĂNG KÝ/);
});

for (const status of [201, 409]) test(`accepted enrollment ${status} with a failed refresh retries GET without duplicate POST`, async t => {
  let posts = 0, reads = 0;
  const view = await setup(t, {
    post: async () => { posts++; if (status === 409) throw apiError(409); return { status }; },
    get: async () => { reads++; if (reads === 2) throw apiError(503); return { data: course('A', reads >= 3) }; },
  });
  await view.click();
  assert.match(view.container.querySelector('[role="alert"]').textContent, /đã được ghi nhận/);
  assert.match(view.container.querySelector('button').textContent, /TẢI LẠI KHÓA HỌC/);
  await view.click();
  assert.equal(posts, 1); assert.equal(reads, 3);
  assert.match(view.container.textContent, /ĐÃ ĐĂNG KÝ/);
});

test('a late failed enrollment cannot put an error on the next course', async t => {
  const request = deferred();
  const view = await setup(t, { post: () => request.promise, get: async url => ({ data: course(url.split('/').at(-1)) }) });
  await view.click(); await view.navigate('B');
  await act(async () => request.reject(apiError(500)));
  assert.equal(view.container.querySelector('[role="alert"]'), null);
  assert.equal(view.container.querySelector('button').disabled, false);
});

test('failed course details can retry instead of leaving the learner on a dead end', async t => {
  let reads = 0;
  const view = await setup(t, { post: async () => ({}), get: async () => {
    if (++reads === 1) throw apiError(503); return { data: course() };
  } });
  assert.match(view.container.querySelector('[role="alert"]').textContent, /Không thể tải/);
  await view.click();
  assert.equal(reads, 2); assert.match(view.container.textContent, /ENROLL NOW/);
});

test('guest enrollment entry remembers the course and does not POST without authentication', async t => {
  let posts = 0;
  const view = await setup(t, { get: async () => ({ data: course() }), post: async () => { posts++; } }, null);
  assert.match(view.container.querySelector('button').textContent, /Đăng nhập để đăng ký/);
  await view.click();
  assert.deepEqual(view.navigations, [['/login', { state: { from: '/courses/A' } }]]);
  assert.equal(posts, 0);
});
