import { test, expect } from '@playwright/test';
import bcrypt from 'bcryptjs';
import { getDbClient, resetUsersTable, insertUser, resetCourseTables } from '../helpers/db.js';
import { assertErrorShape } from '../helpers/assertions.js';

// QA-COURSE-01 — Sprint 3 (EduTrack LMS)
// Phạm vi: CRUD Course/Module/Lesson (Instructor) — FR-05, FR-06, AC-09 (RBAC)
// ⚠️ Vẫn test.skip() — xem ghi chú đầu catalog.spec.js (cùng thư mục).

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
  await insertUser(db, { name: `${role} seed`, email, passwordHash, role });
  const res = await request.post(LOGIN_API, { data: { email, password: PASSWORD } });
  expect(res.status(), `login phải thành công cho role ${role}`).toBe(200);
  const { accessToken } = await res.json();
  return accessToken;
}

test.describe('Course CRUD (Instructor) — FR-05, FR-06', () => {

  test.skip(
    'TC-COURSE-03: instructor tạo course hợp lệ → 201, owner = chính instructor đó [PENDING - phụ thuộc BE-COURSE-01]',
    async ({ request }) => {
      const token = await loginAs(request, 'instructor', 'instructor');

      const res = await request.post(COURSES_API, {
        headers: { Authorization: `Bearer ${token}` },
        data: { title: 'Course mới', description: 'Mô tả course', category: 'general' },
      });

      expect(res.status()).toBe(201);
      const body = await res.json();
      expect(body).toMatchObject({ title: 'Course mới' });
      // Đã chốt với Quân: field response dùng camelCase (instructorId)
      expect(body.instructorId).toBeTruthy();
    }
  );

  test.skip(
    'TC-COURSE-06: student gọi API tạo course → 403 (RBAC) [PENDING - phụ thuộc BE-COURSE-01 + RBAC ownership]',
    async ({ request }) => {
      const token = await loginAs(request, 'student', 'student');

      const res = await request.post(COURSES_API, {
        headers: { Authorization: `Bearer ${token}` },
        data: { title: 'Course từ student', description: '...', category: 'general' },
      });

      await assertErrorShape(res, 403);
    }
  );

  test.skip(
    'TC-COURSE-07: instructor thêm module/lesson vào course mình sở hữu → orderIndex đúng thứ tự [PENDING - phụ thuộc BE-COURSE-01]',
    async ({ request }) => {
      const token = await loginAs(request, 'instructor', 'instructor');

      const courseRes = await request.post(COURSES_API, {
        headers: { Authorization: `Bearer ${token}` },
        data: { title: 'Course có module', description: '...', category: 'general' },
      });
      const course = await courseRes.json();

      // Đã chốt với Quân (contract mục 5):
      // - Tạo module: POST /api/v1/courses/{courseId}/modules
      // - Tạo lesson: POST /api/v1/modules/{moduleId}/lessons
      // Response dùng camelCase: orderIndex
      const modRes = await request.post(`${COURSES_API}/${course.id}/modules`, {
        headers: { Authorization: `Bearer ${token}` },
        data: { title: 'Module 1', orderIndex: 1 },
      });
      expect(modRes.status()).toBe(201);
      const mod = await modRes.json();
      expect(mod.orderIndex).toBe(1);

      const lessonRes = await request.post(`/api/v1/modules/${mod.id}/lessons`, {
        headers: { Authorization: `Bearer ${token}` },
        data: { title: 'Lesson 1', orderIndex: 1, content: 'Nội dung bài học' },
      });
      expect(lessonRes.status()).toBe(201);
      const lesson = await lessonRes.json();
      expect(lesson.orderIndex).toBe(1);
    }
  );

});