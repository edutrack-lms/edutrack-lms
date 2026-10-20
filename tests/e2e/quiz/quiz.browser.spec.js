// QA-QUIZ-01 / Sprint 5 (D3-D4): Browser E2E quiz trên DB test riêng.
import { test, expect } from '@playwright/test';
import bcrypt from 'bcryptjs';
import { getDbClient, insertUser, insertCourse, insertModule, insertLesson, insertEnrollment } from '../helpers/db.js';

const API = '/api/v1';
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

function quizInput() {
  const opts = [{ text: 'yes', isCorrect: true }, { text: 'no', isCorrect: false }];
  return {
    title: 'Quiz',
    maxAttempts: 3,
    questions: [
      { text: 'q1', type: 'single', points: 3, options: opts },
      { text: 'q2', type: 'single', points: 2, options: opts },
    ],
  };
}

async function loginUI(page, email) {
  await page.goto(`${FE}/login`);
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/mật khẩu/i).fill(PASSWORD);
  await page.getByRole('button', { name: /đăng nhập/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

async function seedQuizForUI(request) {
  const tag = uniq();
  const ownerEmail = `qb-owner-${tag}@example.com`;
  const studentEmail = `qb-student-${tag}@example.com`;
  const owner = await insertUser(db, { name: 'qb owner', email: ownerEmail, passwordHash, role: 'instructor' });
  const student = await insertUser(db, { name: 'qb student', email: studentEmail, passwordHash, role: 'student' });
  const course = await insertCourse(db, { instructorId: owner.id, title: `QB course ${tag}`, status: 'published' });
  const mod = await insertModule(db, { courseId: course.id, title: 'M1', orderIndex: 0 });
  const lesson = await insertLesson(db, { moduleId: mod.id, title: 'Quiz 1', type: 'quiz', orderIndex: 0, required: true });
  await insertEnrollment(db, { studentId: student.id, courseId: course.id });

  const login = await request.post(`${API}/auth/login`, { data: { email: ownerEmail, password: PASSWORD } });
  const token = (await login.json()).accessToken;
  const headers = { Authorization: `Bearer ${token}` };
  const created = await request.post(`${API}/lessons/${lesson.id}/quiz`, { headers, data: quizInput() });
  expect(created.status()).toBe(201);
  const quiz = await created.json();
  const published = await request.post(`${API}/quizzes/${quiz.id}/publish`, { headers });
  expect(published.status()).toBe(200);

  const q1 = quiz.questions.find((q) => q.text === 'q1').id;
  const q2 = quiz.questions.find((q) => q.text === 'q2').id;
  return { course, studentEmail, q1, q2 };
}

// Chọn đáp án theo chữ hiển thị trong đúng câu hỏi, không phụ thuộc thứ tự radio.
async function pick(page, questionId, text) {
  await page
    .locator(`label:has(input[name="question-${questionId}"])`)
    .filter({ hasText: text })
    .locator('input')
    .check();
}

async function openQuiz(page, course) {
  await page.goto(`${FE}/courses/${course.id}`);
  await page.getByText('Quiz 1', { exact: true }).click();
  await page.getByTestId('start-quiz-btn').click();
}

test('QZ-UI-01: đúng câu 1, sai câu 2 → 60 điểm và ĐẠT', async ({ page, request }) => {
  const s = await seedQuizForUI(request);
  await loginUI(page, s.studentEmail);
  await openQuiz(page, s.course);

  await pick(page, s.q1, 'yes');
  await pick(page, s.q2, 'no');

  page.once('dialog', (d) => d.accept());
  await page.getByTestId('submit-quiz-btn').click();

  await expect(page.getByTestId('quiz-result-container')).toBeVisible();
  await expect(page.getByTestId('quiz-result-score')).toContainText('60');
  await expect(page.getByTestId('quiz-result-status')).toHaveText(/^ĐẠT \(PASSED\)$/);
});

test('QZ-UI-02: sai cả hai câu → 0 điểm và CHƯA ĐẠT', async ({ page, request }) => {
  const s = await seedQuizForUI(request);
  await loginUI(page, s.studentEmail);
  await openQuiz(page, s.course);

  await pick(page, s.q1, 'no');
  await pick(page, s.q2, 'no');

  page.once('dialog', (d) => d.accept());
  await page.getByTestId('submit-quiz-btn').click();

  await expect(page.getByTestId('quiz-result-container')).toBeVisible();
  await expect(page.getByTestId('quiz-result-score')).toContainText('0');
  await expect(page.getByTestId('quiz-result-status')).toHaveText(/^CHƯA ĐẠT \(FAILED\)$/);
});