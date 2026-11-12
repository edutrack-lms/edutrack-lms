// QA-QUIZ-01 / Sprint 5 (D3-D4): Browser E2E Dashboard trên DB test riêng.
import { test, expect } from '@playwright/test';
import bcrypt from 'bcryptjs';
import { getDbClient, insertUser, insertCourse, insertModule, insertLesson, insertEnrollment } from '../helpers/db.js';

const FE = process.env.FE_BASE_URL ?? 'http://localhost:5173';
const PASSWORD = 'password123';
const uniq = () => Math.random().toString(36).slice(2, 8);

let db;
let passwordHash;
test.beforeAll(async () => {
  db = await getDbClient();
  passwordHash = await bcrypt.hash(PASSWORD, 12);
});
test.afterAll(async () => { if (db) await db.end(); });

async function loginUI(page, email) {
  await page.goto(`${FE}/login`);
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/mật khẩu/i).fill(PASSWORD);
  await page.getByRole('button', { name: /đăng nhập/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

async function seedDashboard() {
  const tag = uniq();
  const ownerEmail = `db-owner-${tag}@example.com`;
  const studentEmail = `db-student-${tag}@example.com`;
  const owner = await insertUser(db, { name: 'db owner', email: ownerEmail, passwordHash, role: 'instructor' });
  const student = await insertUser(db, { name: 'db student', email: studentEmail, passwordHash, role: 'student' });
  const title = `DB course ${tag}`;
  const course = await insertCourse(db, { instructorId: owner.id, title, status: 'published' });
  const mod = await insertModule(db, { courseId: course.id, title: 'M1', orderIndex: 0 });
  await insertLesson(db, { moduleId: mod.id, title: 'L1', type: 'quiz', orderIndex: 0, required: true });
  await insertEnrollment(db, { studentId: student.id, courseId: course.id });
  return { title, ownerEmail, studentEmail };
}

test('DASH-UI-01: học viên thấy khóa đã ghi danh trong My Courses', async ({ page }) => {
  const s = await seedDashboard();
  await loginUI(page, s.studentEmail);
  await page.goto(`${FE}/student/dashboard`);

  const table = page.getByTestId('my-courses-table');
  await expect(table).toBeVisible();
  await expect(table).toContainText(s.title);
});

test('DASH-UI-02: giảng viên chọn được khóa của mình và thấy bảng chỉ số', async ({ page }) => {
  const s = await seedDashboard();
  await loginUI(page, s.ownerEmail);
  await page.goto(`${FE}/instructor/dashboard`);

  const select = page.getByLabel('Khóa học đã xuất bản', { exact: true });
  await expect(select).toBeVisible();
  await expect(select.locator('option', { hasText: s.title })).toHaveCount(1);
  await select.selectOption({ label: s.title });

  await expect(page.getByTestId('instructor-analytics-metrics')).toBeVisible();
});
