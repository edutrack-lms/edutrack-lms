const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { createApp } = require('../index');

const courseId = '00000000-0000-4000-8000-000000000001';
const ownerId = '00000000-0000-4000-8000-000000000002';
const instructorId = '00000000-0000-4000-8000-000000000003';
const moduleId = '00000000-0000-4000-8000-000000000004';
const lessonId = '00000000-0000-4000-8000-000000000005';
const accessToken = 'instructor-token';

async function request(server, method, path, body) {
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json'
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return {
    status: response.status,
    body: await response.json(),
    requestId: response.headers.get('x-request-id')
  };
}

function setup() {
  const mutations = [];
  const db = {
    async query(sql) {
      if (sql.includes('FROM users')) {
        return {
          rows: [{
            id: instructorId,
            name: 'Instructor',
            email: 'instructor@example.com',
            role: 'instructor',
            status: 'active'
          }]
        };
      }
      if (sql.includes('FROM courses WHERE id')) {
        return {
          rows: [{
            id: courseId,
            instructor_id: ownerId,
            title: 'Owned by another instructor',
            description: null,
            category: null,
            status: 'draft',
            created_at: new Date().toISOString()
          }]
        };
      }
      if (sql.includes('FROM lessons l JOIN modules')) {
        return { rows: [{ id: lessonId, module_id: moduleId, instructor_id: ownerId }] };
      }
      if (sql.includes('FROM modules m JOIN courses')) {
        return { rows: [{ id: moduleId, course_id: courseId, instructor_id: ownerId }] };
      }
      if (/^\s*(INSERT|UPDATE|DELETE)\s/i.test(sql)) mutations.push(sql);
      return { rows: [] };
    }
  };
  const tokenService = {
    verifyAccessToken: (token) => {
      assert.equal(token, accessToken);
      return { sub: instructorId, role: 'instructor' };
    }
  };
  return { db, tokenService, mutations };
}

async function withServer(t) {
  const setupResult = setup();
  const server = createServer(createApp(setupResult));
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());
  return { server, ...setupResult };
}

test('non-owner instructor cannot patch a course or execute an update', async (t) => {
  const { server, mutations } = await withServer(t);

  const response = await request(server, 'PATCH', `/api/v1/courses/${courseId}`, {
    title: 'Unauthorized update'
  });

  assert.equal(response.status, 403);
  assert.equal(response.body.code, 'FORBIDDEN');
  assert.ok(response.body.requestId);
  assert.equal(response.requestId, response.body.requestId);
  assert.deepEqual(mutations, []);
});

test('non-owner instructor cannot delete a course or execute a delete', async (t) => {
  const { server, mutations } = await withServer(t);

  const response = await request(server, 'DELETE', `/api/v1/courses/${courseId}`);

  assert.equal(response.status, 403);
  assert.equal(response.body.code, 'FORBIDDEN');
  assert.deepEqual(mutations, []);
});

test('non-owner instructor cannot create a module or execute an insert', async (t) => {
  const { server, mutations } = await withServer(t);

  const response = await request(server, 'POST', `/api/v1/courses/${courseId}/modules`, {
    title: 'Unauthorized module',
    orderIndex: 0
  });

  assert.equal(response.status, 403);
  assert.equal(response.body.code, 'FORBIDDEN');
  assert.deepEqual(mutations, []);
});

test('non-owner instructor cannot mutate modules or lessons', async (t) => {
  const cases = [
    ['PATCH', `/api/v1/courses/modules/${moduleId}`, { title: 'Unauthorized module update' }, 'UPDATE'],
    ['DELETE', `/api/v1/courses/modules/${moduleId}`, undefined, 'DELETE'],
    ['POST', `/api/v1/courses/modules/${moduleId}/lessons`, {
      title: 'Unauthorized lesson',
      type: 'video',
      orderIndex: 0
    }, 'INSERT'],
    ['PATCH', `/api/v1/courses/lessons/${lessonId}`, { title: 'Unauthorized lesson update' }, 'UPDATE'],
    ['DELETE', `/api/v1/courses/lessons/${lessonId}`, undefined, 'DELETE']
  ];

  for (const [method, path, body, mutation] of cases) {
    const { server, mutations } = await withServer(t);
    const response = await request(server, method, path, body);

    assert.equal(response.status, 403, `${method} ${path}`);
    assert.equal(response.body.code, 'FORBIDDEN', `${method} ${path}`);
    assert.equal(mutations.some((sql) => sql.trimStart().startsWith(mutation)), false);
  }
});

test('course patch with no supported fields returns a request error before update', async (t) => {
  const setupResult = setup();
  setupResult.db.query = async function query(sql, values) {
    if (sql.includes('FROM users')) {
      return {
        rows: [{
          id: instructorId,
          name: 'Owner',
          email: 'owner@example.com',
          role: 'instructor',
          status: 'active'
        }]
      };
    }
    if (sql.includes('FROM courses WHERE id')) {
      return {
        rows: [{
          id: courseId,
          instructor_id: instructorId,
          title: 'Owned course',
          description: null,
          category: null,
          status: 'draft',
          created_at: new Date().toISOString()
        }]
      };
    }
    if (/^\s*(INSERT|UPDATE|DELETE)\s/i.test(sql)) setupResult.mutations.push({ sql, values });
    return { rows: [] };
  };
  const server = createServer(createApp(setupResult));
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());

  const response = await request(server, 'PATCH', `/api/v1/courses/${courseId}`, {
    unsupportedField: 'ignored'
  });

  assert.equal(response.status, 400);
  assert.equal(response.body.code, 'INVALID_REQUEST');
  assert.ok(response.body.requestId);
  assert.equal(response.requestId, response.body.requestId);
  assert.deepEqual(setupResult.mutations, []);
});

function contentAccessSetup({ role, userId, enrolled = false } = {}) {
  const courseOwnerId = ownerId;
  const user = {
    id: userId,
    name: role === 'admin' ? 'Admin' : 'Student',
    email: `${role}@example.com`,
    role,
    status: 'active'
  };
  const db = {
    async query(sql) {
      if (sql.includes('SELECT count(*)::int AS total')) return { rows: [{total:1,done:0}] };
      if (sql.includes('FROM users')) return { rows: [user] };
      if (sql.includes('FROM courses WHERE id')) {
        return {
          rows: [{
            id: courseId,
            instructor_id: courseOwnerId,
            title: 'Published course',
            description: 'Course description',
            category: 'Backend',
            status: 'published',
            created_at: new Date().toISOString()
          }]
        };
      }
      if (sql.includes('FROM enrollments')) return { rows: enrolled ? [{ '?column?': 1 }] : [] };
      if (sql.includes('FROM modules WHERE course_id')) {
        return { rows: [{ id: moduleId, course_id: courseId, title: 'Module 1', order_index: 0 }] };
      }
      if (sql.includes('FROM lessons WHERE module_id')) {
        return {
          rows: [{
            id: lessonId,
            module_id: moduleId,
            title: 'Lesson 1',
            type: 'video',
            order_index: 0,
            required: true,
            content: 'private lesson content',
            content_url: 'https://cdn.example.test/lesson.mp4'
          }]
        };
      }
      return { rows: [] };
    }
  };
  const tokenService = {
    verifyAccessToken(token) {
      assert.equal(token, `${role}-token`);
      return { sub: userId };
    }
  };
  return { db, tokenService };
}

async function requestCourseDetail(server, token) {
  const address = server.address();
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  const response = await fetch(`http://127.0.0.1:${address.port}/api/v1/courses/${courseId}`, { headers });
  return {
    status: response.status,
    body: await response.json(),
    requestId: response.headers.get('x-request-id')
  };
}

async function withContentAccessServer(t, options) {
  const server = createServer(createApp(contentAccessSetup(options)));
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());
  return server;
}

test('TC-ENROLL-02: unenrolled student receives public outline without lesson content', async (t) => {
  const server = await withContentAccessServer(t, {
    role: 'student',
    userId: instructorId,
    enrolled: false
  });
  const response = await requestCourseDetail(server, 'student-token');

  assert.equal(response.status, 200);
  assert.equal(response.body.isEnrolled, false);
  assert.equal(response.body.modules[0].lessons[0].content, undefined);
  assert.equal(response.body.modules[0].lessons[0].contentUrl, undefined);
  assert.ok(response.body.modules[0].lessons[0].title);
  assert.ok(response.requestId);
});

test('published course metadata and outline remain public', async (t) => {
  const server = await withContentAccessServer(t, {});
  const response = await requestCourseDetail(server);

  assert.equal(response.status, 200);
  assert.equal(response.body.isEnrolled, false);
  assert.equal(response.body.status, 'published');
  assert.equal(response.body.modules[0].title, 'Module 1');
  assert.equal(response.body.modules[0].lessons[0].content, undefined);
});

test('TC-ENROLL-03: enrolled student receives lesson content', async (t) => {
  const server = await withContentAccessServer(t, {
    role: 'student',
    userId: instructorId,
    enrolled: true
  });
  const response = await requestCourseDetail(server, 'student-token');

  assert.equal(response.status, 200);
  assert.equal(response.body.isEnrolled, true);
  assert.equal(response.body.modules[0].lessons[0].content, 'private lesson content');
  // Sprint 4 D1: legacy contentUrl is never a video source, even without an asset.
  assert.equal(response.body.modules[0].lessons[0].contentUrl, undefined);
  assert.equal(response.body.modules[0].lessons[0].videoAsset, null);
});

test('admin and course owner receive lesson content without enrollment', async (t) => {
  for (const role of ['admin', 'instructor']) {
    const server = await withContentAccessServer(t, {
      role,
      userId: role === 'admin' ? instructorId : ownerId,
      enrolled: false
    });
    const response = await requestCourseDetail(server, `${role}-token`);

    assert.equal(response.status, 200, role);
    assert.equal(response.body.isEnrolled, false, role);
    assert.equal(response.body.modules[0].lessons[0].content, 'private lesson content', role);
  }
});
