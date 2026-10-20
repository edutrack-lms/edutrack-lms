// QA-QUIZ-01 / Sprint 5 (D3-D4): Browser E2E Quiz Editor trên DB test riêng.
import { test, expect } from '@playwright/test';
import bcrypt from 'bcryptjs';
import { getDbClient, insertUser, insertCourse, insertModule, insertLesson } from '../helpers/db.js';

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

async function seedEditorLesson() {
  const tag = uniq();
  const ownerEmail = `ed-owner-${tag}@example.com`;
  const owner = await insertUser(db, { name: 'ed owner', email: ownerEmail, passwordHash, role: 'instructor' });
  const course = await insertCourse(db, { instructorId: owner.id, title: `ED course ${tag}`, status: 'published' });
  const mod = await insertModule(db, { courseId: course.id, title: 'M1', orderIndex: 0 });
  const lesson = await insertLesson(db, { moduleId: mod.id, title: 'Quiz rỗng', type: 'quiz', orderIndex: 0, required: true });
  return { course, ownerEmail, lessonId: lesson.id };
}

test('EDITOR-UI-01: giảng viên tạo đề trên bài quiz rỗng và xuất bản', async ({ page }) => {
  const s = await seedEditorLesson();
  await loginUI(page, s.ownerEmail);
  await page.goto(`${FE}/instructor/courses/${s.course.id}/edit`);

  await page.getByPlaceholder('Nhập tên bài kiểm tra...').first().fill('Quiz E2E');
  await page.getByRole('button', { name: /Thêm câu hỏi/ }).first().click();
  await page.getByPlaceholder('Nhập câu hỏi tại đây...').first().fill('2 + 2 = ?');

  page.once('dialog', (d) => d.accept());
  await page.getByTestId('publish-quiz-btn').click();

  await expect.poll(async () => {
    const { rows } = await db.query(
      'SELECT status FROM quizzes WHERE lesson_id = $1',
      [s.lessonId]
    );
    return rows[0]?.status ?? null;
  }, { timeout: 15_000 }).toBe('published');
});