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
// Phạm vi: Enrollment — FR-09, BR-02, AC-03
// ⚠️ Vẫn test.skip() — xem ghi chú đầu catalog.spec.js (cùng thư mục).
//
// TC-ENROLL-02/03 cần 1 lessonId thật thuộc course — phụ thuộc việc
// BE-COURSE-01 (tạo module/lesson, xem TC-COURSE-07 trong crud.spec.js) đã
// có endpoint thật hay chưa. Tạm để PLACEHOLDER_LESSON_ID, thay bằng lesson
// vừa tạo qua API khi có endpoint.

const LOGIN_API = '/api/v1/auth/login';
const PASSWORD = 'password123';

let db;
let passwordHash;
let instructor;
let course;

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
  instructor = await insertUser(db, {
    name: 'Instructor seed',
    email: `instructor-${Date.now()}@example.com`,
    passwordHash,
    role: 'instructor',
  });
  course = await insertCourse(db, {
    instructorId: instructor.id,
    title: 'Course enroll test',
    status: 'PUBLISHED',
  });
});

async function loginStudent(request) {
  const email = `student-${Date.now()}@example.com`;
  await insertUser(db, { name: 'Student seed', email, passwordHash, role: 'student' });
  const res = await request.post(LOGIN_API, { data: { email, password: PASSWORD } });
  expect(res.status()).toBe(200);
  const { accessToken } = await res.json();
  return accessToken;
}

test.describe('Enrollment (Student) — FR-09, BR-02', () => {

  test.skip(
    'TC-ENROLL-01: student enroll vào course PUBLISHED chưa từng enroll → 201 [PENDING - phụ thuộc BE-COURSE-02]',
    async ({ request }) => {
      const token = await loginStudent(request);
      const res = await request.post(`/api/v1/courses/${course.id}/enroll`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status()).toBe(201);
    }
  );

  test.skip(
    'TC-ENROLL-02: student CHƯA enroll cố xem nội dung chi tiết (lesson) → 403 [PENDING - phụ thuộc BE-COURSE-02]',
    async ({ request }) => {
      const token = await loginStudent(request);
      const res = await request.get('/api/v1/lessons/PLACEHOLDER_LESSON_ID', {
        headers: { Authorization: `Bearer ${token}` },
      });
      await assertErrorShape(res, 403);
    }
  );

  test.skip(
    'TC-ENROLL-03: student ĐÃ enroll xem nội dung chi tiết (lesson) → 200 [PENDING - phụ thuộc BE-COURSE-02]',
    async ({ request }) => {
      const token = await loginStudent(request);
      await request.post(`/api/v1/courses/${course.id}/enroll`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const res = await request.get('/api/v1/lessons/PLACEHOLDER_LESSON_ID', {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status()).toBe(200);
    }
  );

  test.skip(
    'TC-ENROLL-04: student enroll trùng lần 2 vào cùng course → 409 [PENDING - phụ thuộc BE-COURSE-02]',
    async ({ request }) => {
      const token = await loginStudent(request);
      await request.post(`/api/v1/courses/${course.id}/enroll`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const res = await request.post(`/api/v1/courses/${course.id}/enroll`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      await assertErrorShape(res, 409);
    }
  );

});