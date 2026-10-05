import { test, expect } from '@playwright/test';
import bcrypt from 'bcryptjs';
import {
  getDbClient,
  resetUsersTable,
  insertUser,
  resetCourseTables,
} from '../helpers/db.js';
import { assertErrorShape } from '../helpers/assertions.js';

// QA-COURSE-01 — Sprint 3 (EduTrack LMS)
// Phạm vi: Enrollment — FR-09, BR-02, AC-03
//
// CẬP NHẬT sau PR #83: course.routes.js GET /:courseId đã thêm
// course.isCourseEnrolled(db, courseId, userId) — isPrivileged || isEnrolled
// quyết định findCourseWithContent(..., withContent).
//
// XÁC NHẬN LẠI (course.routes.js + openapi-spec.yaml mới nhất): KHÔNG có
// endpoint GET /lessons/{lessonId} riêng. Chỉ có PATCH/DELETE
// /courses/lessons/{lessonId} và POST /lessons/{lessonId}/progress (tiến độ
// video, không liên quan). Nội dung lesson lộ qua field content/contentUrl
// NẰM LỒNG trong response GET /courses/{courseId} (modules[].lessons[]).
// => Viết lại hoàn toàn TC-ENROLL-02/03, bỏ PLACEHOLDER_LESSON_ID và kỳ
// vọng 403 (sai thiết kế) — course published thì GET luôn 200, chỉ
// content/contentUrl bị ẩn hay không.
//
// ⚠️ CHƯA CONFIRMED 100%: khi withContent=false, content/contentUrl trả về
// `null` (khớp kiểu "[string, 'null']" trong Lesson schema) hay field bị bỏ
// hẳn khỏi JSON. Test dưới assert === null. Nếu chạy thật fail vì field
// undefined/omitted thay vì null, đó là tín hiệu cần xem course.service.js
// (findCourseWithContent), không phải lỗi test viết sai.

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

// Tạo course (published) + 1 module + 1 lesson có content/contentUrl thật,
// toàn bộ qua API thật (không qua DB helper insertModule/insertLesson, vì
// chưa re-confirm signature sau các lần sửa trước).
async function seedPublishedCourseWithLesson(request) {
  const { token: instructorToken } = await loginAs(request, 'instructor', 'instructor');

  const courseRes = await request.post(COURSES_API, {
    headers: { Authorization: `Bearer ${instructorToken}` },
    data: { title: 'Course có nội dung', description: '...', category: 'general', status: 'published' },
  });
  expect(courseRes.status(), 'tạo course tiền đề phải thành công').toBe(201);
  const course = await courseRes.json();

  const modRes = await request.post(`${COURSES_API}/${course.id}/modules`, {
    headers: { Authorization: `Bearer ${instructorToken}` },
    data: { title: 'Module 1', orderIndex: 1 },
  });
  expect(modRes.status(), 'tạo module tiền đề phải thành công').toBe(201);
  const mod = await modRes.json();

  const lessonRes = await request.post(`${COURSES_API}/modules/${mod.id}/lessons`, {
    headers: { Authorization: `Bearer ${instructorToken}` },
    data: {
      title: 'Lesson bí mật',
      type: 'video',
      orderIndex: 1,
      content: 'Nội dung chi tiết lesson',
      contentUrl: 'https://example.com/video.mp4',
    },
  });
  expect(lessonRes.status(), 'tạo lesson tiền đề phải thành công').toBe(201);

  return course;
}

function findSeededLesson(courseBody) {
  // Course → modules[].lessons[] theo schema Course/Module/Lesson (openapi-spec.yaml)
  const mod = courseBody.modules?.find((m) => m.title === 'Module 1');
  return mod?.lessons?.find((l) => l.title === 'Lesson bí mật');
}

test.describe('Enrollment (Student) — FR-09, BR-02', () => {

  test('TC-ENROLL-01: student enroll vào course PUBLISHED chưa từng enroll → 201', async ({ request }) => {
    const course = await seedPublishedCourseWithLesson(request);
    const { token } = await loginAs(request, 'student', 'student');

    const res = await request.post(`${COURSES_API}/${course.id}/enroll`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(201);
  });

  test('TC-ENROLL-02: student CHƯA enroll xem course → 200, outline công khai vẫn thấy, content/contentUrl bị ẩn', async ({ request }) => {
    const course = await seedPublishedCourseWithLesson(request);
    const { token } = await loginAs(request, 'student', 'student');

    const res = await request.get(`${COURSES_API}/${course.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(200);

    const body = await res.json();
    const lesson = findSeededLesson(body);
    expect(lesson, 'phải tìm thấy lesson đã seed trong response').toBeTruthy();

    // Outline công khai: title/type/orderIndex vẫn phải thấy (theo yêu cầu Quân).
    expect(lesson.title).toBe('Lesson bí mật');
    expect(lesson.type).toBe('video');
    expect(lesson.orderIndex).toBe(1);

    // "Không có giá trị" = null HOẶC undefined (không ép cứng null, vì chưa
    // confirm findCourseWithContent trả null hay bỏ field hẳn). Nếu server
    // trả '' (chuỗi rỗng) thì test này vẫn FAIL đúng — đó là bug thật cần báo.
    expect([null, undefined]).toContain(lesson.content);
    expect([null, undefined]).toContain(lesson.contentUrl);
  });

  test('TC-ENROLL-03: student ĐÃ enroll xem course → 200, content/contentUrl lesson hiển thị đầy đủ', async ({ request }) => {
    const course = await seedPublishedCourseWithLesson(request);
    const { token } = await loginAs(request, 'student', 'student');

    const enrollRes = await request.post(`${COURSES_API}/${course.id}/enroll`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(enrollRes.status(), 'enroll tiền đề phải thành công').toBe(201);

    const res = await request.get(`${COURSES_API}/${course.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(200);

    const body = await res.json();
    const lesson = findSeededLesson(body);
    expect(lesson, 'phải tìm thấy lesson đã seed trong response').toBeTruthy();
    expect(lesson.content).toBe('Nội dung chi tiết lesson');
    expect(lesson.contentUrl).toBe('https://example.com/video.mp4');
  });

  test('TC-ENROLL-04: student enroll trùng lần 2 vào cùng course → 409', async ({ request }) => {
    const course = await seedPublishedCourseWithLesson(request);
    const { token } = await loginAs(request, 'student', 'student');

    const first = await request.post(`${COURSES_API}/${course.id}/enroll`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(first.status(), 'lần enroll đầu tiên phải thành công').toBe(201);

    const res = await request.post(`${COURSES_API}/${course.id}/enroll`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    await assertErrorShape(res, 409);
  });

}); 