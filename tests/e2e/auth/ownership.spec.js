import { test, expect } from '@playwright/test';
import bcrypt from 'bcryptjs';
import {
  getDbClient,
  resetUsersTable,
  insertUser,
  resetCourseTables,
  insertCourse,
} from '../helpers/db.js';
import { assertErrorShape } from '../helpers/assertions.js';

// QA-COURSE-01 — Sprint 3 (EduTrack LMS)
// BR-07, SEC-04: instructor chỉ được sửa course của chính mình.
// Gộp vào đây (không tách riêng tests/e2e/course/ownership.spec.js) — quyết định của Tài.
// Case Submission KHÔNG đổi, vẫn dời sang Sprint 5 (endpoint chưa tồn tại, M2).
//
// CONFIRMED theo course.routes.js thật: PATCH /:courseId dùng ownerOrAdmin()
// — chỉ admin hoặc row.instructor_id === req.auth.user.id được sửa, còn lại 403.
// BE-COURSE-01 đã merge nên bỏ .skip() cho 2 case course-ownership.

const LOGIN_API = '/api/v1/auth/login';
const COURSES_API = '/api/v1/courses';
const PASSWORD = 'password123';

let db;
let passwordHash;

test.beforeAll(async () => {
  db = await getDbClient();
  passwordHash = await bcrypt.hash(PASSWORD, 12);
});

test.afterAll(async () => {
  await db?.end();
});

test.beforeEach(async () => {
  await resetCourseTables(db);
  await resetUsersTable(db);
});

async function loginAs(request, role, emailPrefix) {
  const email = `${emailPrefix}-${Date.now()}@example.com`;
  const user = await insertUser(db, { name: `${role} seed`, email, passwordHash, role });
  const res = await request.post(LOGIN_API, { data: { email, password: PASSWORD } });
  expect(res.status(), `login phải thành công cho role ${role}`).toBe(200);
  const { accessToken } = await res.json();
  return { token: accessToken, user };
}

test.describe('Course Ownership — BR-07, SEC-04', () => {

  test('instructor sửa course của chính mình → cho phép (200)', async ({ request }) => {
    const { token, user } = await loginAs(request, 'instructor', 'owner');
    const own = await insertCourse(db, {
      instructorId: user.id,
      title: 'Course của owner',
      status: 'draft',
    });

    const res = await request.patch(`${COURSES_API}/${own.id}`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { title: 'Course đã sửa bởi chính owner' },
    });

    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.title).toBe('Course đã sửa bởi chính owner');
  });

  test('instructor sửa course của người khác → 403', async ({ request }) => {
    const owner = await insertUser(db, {
      name: 'Owner thật',
      email: `owner-${Date.now()}@example.com`,
      passwordHash,
      role: 'instructor',
    });
    const otherCourse = await insertCourse(db, {
      instructorId: owner.id,
      title: 'Course của người khác',
      status: 'draft',
    });

    const { token } = await loginAs(request, 'instructor', 'intruder');
    const res = await request.patch(`${COURSES_API}/${otherCourse.id}`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { title: 'Cố sửa course không phải của mình' },
    });

    await assertErrorShape(res, 403);
  });

  // Submission API chưa tồn tại (Sprint 5, M2) — giữ nguyên pending, không đổi.
  test.skip('student đọc submission của student khác → 403 [PENDING - phụ thuộc M2]', async () => {});

});