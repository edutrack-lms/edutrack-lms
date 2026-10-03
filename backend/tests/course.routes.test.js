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

async function request(server, method, path, body, token = accessToken) {
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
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

test('student can enroll in a published course', async (t) => {
  const studentId = '00000000-0000-4000-8000-000000000006';
  const setupResult = {
    db: {
      async query(sql) {
        if (sql.includes('FROM users')) {
          return { rows: [{ id: studentId, name: 'Student', role: 'student', status: 'active' }] };
        }
        if (sql.includes('SELECT id, status FROM courses')) {
          return { rows: [{ id: courseId, status: 'published' }] };
        }
        if (sql.includes('INSERT INTO enrollments')) {
          return {
            rows: [{
              id: '00000000-0000-4000-8000-000000000007',
              student_id: studentId,
              course_id: courseId,
              status: 'active',
              enrolled_at: '2026-01-01T00:00:00.000Z',
              completed_at: null
            }]
          };
        }
        return { rows: [] };
      }
    },
    tokenService: {
      verifyAccessToken: (token) => {
        assert.equal(token, 'student-token');
        return { sub: studentId, role: 'student' };
      }
    }
  };
  const server = createServer(createApp(setupResult));
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());

  const response = await request(server, 'POST', `/api/v1/courses/${courseId}/enroll`, undefined, 'student-token');

  assert.equal(response.status, 201);
  assert.deepEqual(response.body, {
    id: '00000000-0000-4000-8000-000000000007',
    studentId,
    courseId,
    status: 'active',
    enrolledAt: '2026-01-01T00:00:00.000Z',
    completedAt: null
  });
});

test('duplicate enrollment returns a conflict error', async (t) => {
  const studentId = '00000000-0000-4000-8000-000000000006';
  const setupResult = {
    db: {
      async query(sql) {
        if (sql.includes('FROM users')) {
          return { rows: [{ id: studentId, name: 'Student', role: 'student', status: 'active' }] };
        }
        if (sql.includes('SELECT id, status FROM courses')) {
          return { rows: [{ id: courseId, status: 'published' }] };
        }
        if (sql.includes('INSERT INTO enrollments')) {
          const error = new Error('duplicate');
          error.code = '23505';
          throw error;
        }
        return { rows: [] };
      }
    },
    tokenService: {
      verifyAccessToken: () => ({ sub: studentId, role: 'student' })
    }
  };
  const server = createServer(createApp(setupResult));
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());

  const response = await request(server, 'POST', `/api/v1/courses/${courseId}/enroll`, undefined, 'student-token');

  assert.equal(response.status, 409);
  assert.equal(response.body.code, 'ALREADY_ENROLLED');
  assert.ok(response.body.requestId);
});
