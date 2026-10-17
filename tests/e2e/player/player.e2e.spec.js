// tests/e2e/player/player.e2e.spec.js
// QA-VIDEO-01 / issue #33: E2E player. Dữ liệu tạo qua DB helper, UI kiểm tra qua Playwright.
import { test, expect } from '@playwright/test';
import bcrypt from 'bcryptjs';
import { getDbClient, insertUser, insertCourse, insertModule, insertLesson, insertEnrollment } from '../helpers/db.js';

const FE = process.env.FE_BASE_URL ?? 'http://localhost:5173';
const PASSWORD = 'password123';
// Đường dẫn fixture trên máy: đặt trong biến môi trường, không ghi cứng.
// Ví dụ (Windows): set VIDEO_FIXTURE_PATH=C:\Users\htai7\edutrack-fixtures\lesson-120s.mp4
const VIDEO_FILE = process.env.VIDEO_FIXTURE_PATH;
const VIDEO_URL = 'https://cdn.example.test/videos/lesson-120s.mp4';
const uniq = () => Math.random().toString(36).slice(2, 8);

let db;
let passwordHash;
test.beforeAll(async () => {
  test.skip(!VIDEO_FILE, 'Thiếu VIDEO_FIXTURE_PATH');
  db = await getDbClient();
  passwordHash = await bcrypt.hash(PASSWORD, 12);
});
test.afterAll(async () => { if (db) await db.end(); });

// Tạo khóa học published, một lesson video, asset ở trạng thái cho trước, và học viên.
async function seedPlayable({ status = 'ready', enrolled = true } = {}) {
  const tag = uniq();
  const owner = await insertUser(db, { name: 'pl owner', email: `pl-owner-${tag}@example.com`, passwordHash, role: 'instructor' });
  const student = await insertUser(db, { name: 'pl student', email: `pl-student-${tag}@example.com`, passwordHash, role: 'student' });
  const course = await insertCourse(db, { instructorId: owner.id, title: `PL course ${tag}`, status: 'published' });
  const mod = await insertModule(db, { courseId: course.id, title: 'M1', orderIndex: 0 });
  const lesson = await insertLesson(db, { moduleId: mod.id, title: 'L1', type: 'video', orderIndex: 0 });
  await db.query(
    'INSERT INTO video_assets (lesson_id, storage_url, duration, status) VALUES ($1, $2, $3, $4)',
    [lesson.id, VIDEO_URL, 120, status]
  ); // ASSUMPTION A3: cột video_assets đúng như tên ở đây
  if (enrolled) await insertEnrollment(db, { studentId: student.id, courseId: course.id });
  return { course, lesson, student, email: `pl-student-${tag}@example.com` };
}

// Đăng nhập qua UI. Label đã xác nhận: "Địa chỉ Email" (id="email") và "Mật khẩu" (id="password").
async function loginUI(page, email) {
  await page.goto(`${FE}/login`);
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/mật khẩu/i).fill(PASSWORD);
  await page.getByRole('button', { name: /đăng nhập/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

// Trả file mp4 thật thay cho storageUrl giả. Lưu ý: không hỗ trợ Range, nên tua có thể không ổn định.
async function serveVideo(page) {
  await page.route(VIDEO_URL, (route) => route.fulfill({ path: VIDEO_FILE, contentType: 'video/mp4' }));
}

test('resume: mở lại đúng vị trí đã lưu', async ({ page }) => {
  test.fail(true, 'BUG: frontend không tua tới last_position khi mở lại — xem issue #112');
  const { course, lesson, student, email } = await seedPlayable({ status: 'ready' });
  await db.query(
    'INSERT INTO lesson_progress (student_id, lesson_id, percent, completed, last_position) VALUES ($1, $2, $3, $4, $5)',
    [student.id, lesson.id, 50, false, 60]
  );
  await serveVideo(page);
  await loginUI(page, email);
  await page.goto(`${FE}/courses/${course.id}`);
  await page.getByText('L1', { exact: true }).click();
  const video = page.locator('video');
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate((v) => Math.round(v.currentTime))).toBeGreaterThanOrEqual(59);
  await expect.poll(() => video.evaluate((v) => Math.round(v.currentTime))).toBeLessThanOrEqual(61);
});

test('chưa enroll: không có video, hiện thông báo Cần Enroll', async ({ page }) => {
  const { course, email } = await seedPlayable({ enrolled: false });
  await loginUI(page, email);
  await page.goto(`${FE}/courses/${course.id}`);
  await page.getByText('L1', { exact: true }).click();
  await expect(page.getByText('Cần Enroll để xem nội dung')).toBeVisible();
  await expect(page.locator('video')).toHaveCount(0);
});

test('đã enroll, video ready: player tải được metadata', async ({ page }) => {
  const { course, email } = await seedPlayable({ status: 'ready' });
  await serveVideo(page);
  await loginUI(page, email);
  await page.goto(`${FE}/courses/${course.id}`);
  await page.getByText('L1', { exact: true }).click();
  const video = page.locator('video');
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate((v) => v.readyState)).toBeGreaterThanOrEqual(1);
});

test('video processing: hiện trạng thái đang xử lý, không có player', async ({ page }) => {
  const { course, email } = await seedPlayable({ status: 'processing' });
  await loginUI(page, email);
  await page.goto(`${FE}/courses/${course.id}`);
  await page.getByText('L1', { exact: true }).click();
  await expect(page.getByText('Video đang được xử lý')).toBeVisible();
  await expect(page.locator('video')).toHaveCount(0);
});

test('đang phát: gửi progress với payload chỉ có watchedSeconds (số nguyên)', async ({ page }) => {
  const { course, email } = await seedPlayable({ status: 'ready' });
  await serveVideo(page);
  await loginUI(page, email);
  await page.goto(`${FE}/courses/${course.id}`);
  await page.getByText('L1', { exact: true }).click();
  const video = page.locator('video');
  await expect(video).toBeVisible();
  const reqPromise = page.waitForRequest(
    (r) => r.url().includes('/progress') && r.method() === 'POST',
    { timeout: 25_000 }
  );
  await video.evaluate((v) => v.play().catch(() => {}));
  const payload = (await reqPromise).postDataJSON();
  expect(Object.keys(payload)).toEqual(['watchedSeconds']);
  expect(Number.isInteger(payload.watchedSeconds)).toBe(true);
});

// TODO: E2E-09 (không gửi khi pause) và E2E-08 chi tiết hơn sau khi các test trên pass.