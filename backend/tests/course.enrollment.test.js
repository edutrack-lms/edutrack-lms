const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { createApp } = require('../index');

const courseId = '00000000-0000-4000-8000-000000000001';
const studentId = '00000000-0000-4000-8000-000000000002';
const instructorId = '00000000-0000-4000-8000-000000000003';

async function request(server, token) {
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/api/v1/courses/${courseId}/enroll`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` }
  });
  return { status: response.status, body: await response.json() };
}

function setup({ courseStatus = 'published', duplicate = false } = {}) {
  const db = {
    async query(sql, values) {
      if (sql.includes('FROM users')) {
        const user = values[0] === studentId
          ? { id: studentId, role: 'student' }
          : { id: instructorId, role: 'instructor' };
        return { rows: [{ ...user, name: 'Test User', email: 'test@example.com', status: 'active' }] };
      }
      if (sql.includes('SELECT id FROM courses')) {
        return { rows: courseStatus === 'published' ? [{ id: courseId }] : [] };
      }
      if (sql.includes('INSERT INTO enrollments')) {
        if (duplicate) throw Object.assign(new Error('duplicate enrollment'), { code: '23505' });
        return {
          rows: [{
            id: '00000000-0000-4000-8000-000000000004',
            student_id: studentId,
            course_id: courseId,
            status: 'active',
            enrolled_at: '2026-10-04T00:00:00.000Z'
          }]
        };
      }
      return { rows: [] };
    }
  };
  const tokenService = {
    verifyAccessToken(token) {
      return { sub: token === 'student-token' ? studentId : instructorId };
    }
  };
  return { db, tokenService };
}

async function withServer(t, options) {
  const server = createServer(createApp(setup(options)));
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());
  return server;
}

test('student enrolls in a published course', async (t) => {
  const server = await withServer(t);
  const response = await request(server, 'student-token');

  assert.equal(response.status, 201);
  assert.equal(response.body.status, 'active');
  assert.equal(response.body.courseId, courseId);
});

test('non-student cannot enroll', async (t) => {
  const server = await withServer(t);
  const response = await request(server, 'instructor-token');

  assert.equal(response.status, 403);
  assert.equal(response.body.code, 'FORBIDDEN');
  assert.ok(response.body.requestId);
});

test('draft course is not exposed for enrollment', async (t) => {
  const server = await withServer(t, { courseStatus: 'draft' });
  const response = await request(server, 'student-token');

  assert.equal(response.status, 404);
  assert.equal(response.body.code, 'NOT_FOUND');
});

test('duplicate enrollment returns conflict from the database constraint', async (t) => {
  const server = await withServer(t, { duplicate: true });
  const response = await request(server, 'student-token');

  assert.equal(response.status, 409);
  assert.equal(response.body.code, 'ALREADY_ENROLLED');
  assert.ok(response.body.requestId);
});
