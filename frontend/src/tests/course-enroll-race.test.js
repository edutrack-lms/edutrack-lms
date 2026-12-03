import test from 'node:test';
import assert from 'node:assert/strict';
import { act, apiError, deferred, event, loadSource, React, render } from './helpers/render.js';

const course = (id, isEnrolled = false) => ({
  id, title: `Course ${id}`, description: '', instructorId: 'owner', isEnrolled, modules: [],
});

async function setup(t, api) {
  let id = 'A';
  const { CourseDetail } = loadSource('pages/courses/CourseDetail.tsx', {
    '@/lib/api': { api },
    '@/store/authStore': { useAuthStore: () => ({ user: { id: 'student', role: 'student' } }) },
    'react-router-dom': { Link: ({ children, to }) => React.createElement('a', { href: to }, children), useParams: () => ({ id }), useNavigate: () => () => {} },
    '@/components/ui/button': { Button: ({ children, ...props }) => React.createElement('button', props, children) },
  });
  const view = await render(CourseDetail);
  t.after(() => view.unmount());
  return {
    ...view,
    button: () => view.container.querySelector('button'),
    async navigate(nextId) { id = nextId; await view.update(); },
    async enroll() {
      const button = view.container.querySelector('button');
      assert.ok(button, 'Enrollment button must exist');
      assert.equal(button.disabled, false, 'The current course must be enrollable');
      await event(button, 'click');
    },
  };
}

for (const status of [201, 409]) {
  test(`pending A -> B: B can enroll; late A ${status} cannot replace B or reset B's pending state`, async (t) => {
    const a = deferred(), b = deferred();
    const posts = [], reads = [];
    let bEnrolled = false;
    const view = await setup(t, {
      post: (url) => {
        posts.push(url);
        return url === '/courses/A/enroll' ? a.promise : b.promise;
      },
      get: async (url) => {
        reads.push(url);
        return { data: url === '/courses/A' ? course('A', reads.length > 2) : course('B', bEnrolled) };
      },
    });
    await view.enroll();
    assert.equal(view.button().disabled, true);
    assert.match(view.button().textContent, /ĐANG XỬ LÝ/);

    await view.navigate('B');
    assert.match(view.container.textContent, /Course B/i);
    assert.equal(view.button().disabled, false, 'Changing course must reset isEnrolling');
    assert.equal(view.button().textContent, 'ENROLL NOW');
    await view.enroll();
    assert.deepEqual(posts, ['/courses/A/enroll', '/courses/B/enroll']);

    await act(async () => {
      if (status === 409) a.reject(apiError(409));
      else a.resolve({ status });
    });
    assert.match(view.container.textContent, /Course B/i);
    assert.doesNotMatch(view.container.textContent, /Course A/i);
    assert.equal(view.button().disabled, true, 'A finally must not reset an enrollment still pending for B');
    assert.match(view.button().textContent, /ĐANG XỬ LÝ/);

    bEnrolled = true;
    await act(async () => b.resolve({ status: 201 }));
    assert.match(view.container.textContent, /Course B/i);
    assert.equal(view.button().textContent.trim(), 'ĐÃ ĐĂNG KÝ');
    assert.equal(reads.at(-1), '/courses/B');
  });

  test(`pending A -> B: after late A ${status}, B's idle enrollment button remains enabled`, async (t) => {
    const a = deferred();
    const view = await setup(t, {
      post: () => a.promise,
      get: async (url) => ({ data: course(url.endsWith('/A') ? 'A' : 'B') }),
    });
    await view.enroll();
    await view.navigate('B');
    await act(async () => {
      if (status === 409) a.reject(apiError(409));
      else a.resolve({ status });
    });
    assert.match(view.container.textContent, /Course B/i);
    assert.equal(view.button().disabled, false);
    assert.equal(view.button().textContent, 'ENROLL NOW');
  });

  test(`staying on A: enrollment ${status} refreshes course authorization as before`, async (t) => {
    let enrolled = false;
    const reads = [];
    const view = await setup(t, {
      post: async () => {
        enrolled = true;
        if (status === 409) throw apiError(409);
        return { status };
      },
      get: async (url) => { reads.push(url); return { data: course('A', enrolled) }; },
    });
    await view.enroll();
    assert.equal(view.button().textContent.trim(), 'ĐÃ ĐĂNG KÝ');
    assert.deepEqual(reads, ['/courses/A', '/courses/A']);
  });
}

test('changing course aborts the initial read and ignores its late response', async (t) => {
  const a = deferred();
  let aSignal;
  const view = await setup(t, {
    post: async () => ({ status: 201 }),
    get: (url, config) => {
      if (url === '/courses/A') { aSignal = config.signal; return a.promise; }
      return Promise.resolve({ data: course('B') });
    },
  });
  await view.navigate('B');
  assert.equal(aSignal.aborted, true);
  await act(async () => a.resolve({ data: course('A') }));
  assert.match(view.container.textContent, /Course B/i);
  assert.doesNotMatch(view.container.textContent, /Course A/i);
});
