import { test, expect } from '@playwright/test';
import bcrypt from 'bcryptjs';
import { getDbClient, resetUsersTable, insertUser, resetCourseTables } from '../helpers/db.js';
import { assertErrorShape } from '../helpers/assertions.js';

// QA-COURSE-01 — Sprint 3 (EduTrack LMS)
// Phạm vi: CRUD Course/Module/Lesson (Instructor) — FR-05, FR-06, AC-09 (RBAC)
//
// Đã đối chiếu với course.routes.js + openapi-spec.yaml thật:
// - Tạo module: POST /api/v1/courses/{courseId}/modules
// - Tạo lesson: POST /api/v1/courses/modules/{moduleId}/lessons
//   (có tiền tố /courses/modules — KHÔNG phải /modules/...)
// - Response dùng camelCase: instructorId, orderIndex
// - Tạo lesson BẮT BUỘC field `type` ('video'|'quiz') — thiếu sẽ bị 400.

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

// Trả về { token, user } để test có thể đối chiếu id của user đã seed.
async function loginAs(request, role, emailPrefix) {
  const email = `${emailPrefix}-${Date.now()}@example.com`;
  const user = await insertUser(db, { name: `${role} seed`, email, passwordHash, role });
  const res = await request.post(LOGIN_API, { data: { email, password: PASSWORD } });
  expect(res.status(), `login phải thành công cho role ${role}`).toBe(200);
  const { accessToken } = await res.json();
  return { token: accessToken, user };
}

test.describe('Course CRUD (Instructor) — FR-05, FR-06', () => {

  test(
    'TC-COURSE-03: instructor tạo course hợp lệ → 201, owner = chính instructor đó',
    async ({ request }) => {
      const { token, user } = await loginAs(request, 'instructor', 'instructor');

      const res = await request.post(COURSES_API, {
        headers: { Authorization: `Bearer ${token}` },
        data: { title: 'Course mới', description: 'Mô tả course', category: 'general' },
      });

      expect(res.status()).toBe(201);
      const body = await res.json();
      expect(body).toMatchObject({ title: 'Course mới' });
      expect(body.instructorId).toBeTruthy();
      // Owner phải đúng là instructor vừa đăng nhập (so sánh dạng string
      // để tránh lệch kiểu number/uuid giữa DB và JSON).
      expect(String(body.instructorId)).toBe(String(user.id));
    }
  );

  test(
    'TC-COURSE-06: student gọi API tạo course → 403 (RBAC)',
    async ({ request }) => {
      const { token } = await loginAs(request, 'student', 'student');

      const res = await request.post(COURSES_API, {
        headers: { Authorization: `Bearer ${token}` },
        data: { title: 'Course từ student', description: '...', category: 'general' },
      });

      await assertErrorShape(res, 403);
    }
  );

  test(
    'TC-COURSE-07: instructor thêm module/lesson vào course mình sở hữu → orderIndex đúng thứ tự',
    async ({ request }) => {
      const { token } = await loginAs(request, 'instructor', 'instructor');

      const courseRes = await request.post(COURSES_API, {
        headers: { Authorization: `Bearer ${token}` },
        data: { title: 'Course có module', description: '...', category: 'general' },
      });
      expect(courseRes.status(), 'tạo course tiền đề phải thành công').toBe(201);
      const course = await courseRes.json();

      const modRes = await request.post(`${COURSES_API}/${course.id}/modules`, {
        headers: { Authorization: `Bearer ${token}` },
        data: { title: 'Module 1', orderIndex: 1 },
      });
      expect(modRes.status()).toBe(201);
      const mod = await modRes.json();
      expect(mod.orderIndex).toBe(1);

      const lessonRes = await request.post(`${COURSES_API}/modules/${mod.id}/lessons`, {
        headers: { Authorization: `Bearer ${token}` },
        data: { title: 'Lesson 1', type: 'video', orderIndex: 1, content: 'Nội dung bài học' },
      });
      expect(lessonRes.status()).toBe(201);
      const lesson = await lessonRes.json();
      expect(lesson.orderIndex).toBe(1);
    }
  );

});