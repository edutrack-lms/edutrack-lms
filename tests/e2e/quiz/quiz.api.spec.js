// tests/e2e/quiz/quiz.api.spec.js
// QA-QUIZ-01 / Sprint 5 (D2): API test quiz trên DB test. Mỗi test tự seed dữ liệu riêng.
import { test, expect } from '@playwright/test';
import bcrypt from 'bcryptjs';
import { getDbClient, insertUser, insertCourse, insertModule, insertLesson, insertEnrollment } from '../helpers/db.js';

const API = '/api/v1';
const PASSWORD = 'password123';
const uniq = () => Math.random().toString(36).slice(2, 8);
const auth = (token) => ({ Authorization: `Bearer ${token}` });

let db;
let passwordHash;
test.beforeAll(async () => {
  db = await getDbClient();
  passwordHash = await bcrypt.hash(PASSWORD, 12);
});
test.afterAll(async () => { if (db) await db.end(); });

async function login(request, email) {
  const res = await request.post(`${API}/auth/login`, { data: { email, password: PASSWORD } });
  expect(res.status()).toBe(200);
  return (await res.json()).accessToken;
}

// Giảng viên, học viên, khóa học published, bài học quiz; học viên đã enroll.
async function seedQuizLesson() {
  const tag = uniq();
  const instructor = await insertUser(db, { name: 'qz owner', email: `qz-owner-${tag}@example.com`, passwordHash, role: 'instructor' });
  const student = await insertUser(db, { name: 'qz student', email: `qz-student-${tag}@example.com`, passwordHash, role: 'student' });
  const course = await insertCourse(db, { instructorId: instructor.id, title: `QZ course ${tag}`, status: 'published' });
  const mod = await insertModule(db, { courseId: course.id, title: 'M1', orderIndex: 0 });
  const lesson = await insertLesson(db, { moduleId: mod.id, title: 'Quiz 1', type: 'quiz', orderIndex: 0, required: true });
  await insertEnrollment(db, { studentId: student.id, courseId: course.id });
  return {
    lessonId: lesson.id,
    instructorEmail: `qz-owner-${tag}@example.com`,
    studentEmail: `qz-student-${tag}@example.com`,
  };
}

// Hai câu: câu 1 (3 điểm) và câu 2 (2 điểm). Chỉ đúng câu 1 thì score = 60.
function quizInput({ maxAttempts = 3 } = {}) {
  const opts = [{ text: 'yes', isCorrect: true }, { text: 'no', isCorrect: false }];
  return {
    title: 'Quiz',
    maxAttempts,
    questions: [
      { text: 'q1', type: 'single', points: 3, options: opts },
      { text: 'q2', type: 'single', points: 2, options: opts },
    ],
  };
}

// Một câu nhiều đáp án (2 đáp án đúng a, b; 1 sai c), 2 điểm.
function multiQuizInput() {
  return {
    title: 'Quiz multi',
    maxAttempts: 2,
    questions: [
      {
        text: 'multi', type: 'multiple', points: 2,
        options: [
          { text: 'a', isCorrect: true },
          { text: 'b', isCorrect: true },
          { text: 'c', isCorrect: false },
        ],
      },
    ],
  };
}

// Tạo quiz rồi publish (student không làm được bài khi quiz còn là draft).
async function createAndPublishQuiz(request, token, lessonId, input) {
  const created = await request.post(`${API}/lessons/${lessonId}/quiz`, { headers: auth(token), data: input });
  expect(created.status()).toBe(201);
  const quiz = await created.json();
  const published = await request.post(`${API}/quizzes/${quiz.id}/publish`, { headers: auth(token) });
  expect(published.status()).toBe(200);
  return quiz;
}

async function startAttempt(request, token, quizId) {
  return request.post(`${API}/quizzes/${quizId}/attempts`, { headers: auth(token) });
}

async function startAndGetId(request, token, quizId) {
  const res = await startAttempt(request, token, quizId);
  expect(res.status()).toBeLessThan(300);
  return (await res.json()).id; // attemptDto.id = submissionId
}

async function submit(request, token, submissionId, answers) {
  return request.post(`${API}/submissions/${submissionId}/submit`, { headers: auth(token), data: { answers } });
}

// Chỉ trả lời đúng câu 1 (3 điểm) → score = 60, passed = true.
const firstQuestionCorrect = (quiz) => {
  const q = quiz.questions[0];
  return [{ questionId: q.id, selectedOptionIds: q.options.filter((o) => o.isCorrect).map((o) => o.id) }];
};

// Chọn đáp án theo text (dùng cho câu nhiều đáp án).
const pickByText = (q, texts) => q.options.filter((o) => texts.includes(o.text)).map((o) => o.id);

test('QZ-AUTH-01: maxAttempts = 0 bị từ chối (400)', async ({ request }) => {
  const s = await seedQuizLesson();
  const instructor = await login(request, s.instructorEmail);
  const res = await request.post(`${API}/lessons/${s.lessonId}/quiz`, {
    headers: auth(instructor),
    data: quizInput({ maxAttempts: 0 }),
  });
  expect(res.status()).toBe(400);
});

test('QZ-ATT-01: hết lượt thì start bị từ chối (403)', async ({ request }) => {
  const s = await seedQuizLesson();
  const instructor = await login(request, s.instructorEmail);
  const student = await login(request, s.studentEmail);
  const quiz = await createAndPublishQuiz(request, instructor, s.lessonId, quizInput({ maxAttempts: 3 }));
  for (let i = 0; i < 3; i++) {
    const id = await startAndGetId(request, student, quiz.id);
    expect((await submit(request, student, id, [])).status()).toBe(200);
  }
  expect((await startAttempt(request, student, quiz.id)).status()).toBe(403);
});

test('QZ-SC-01: nộp rỗng được 0 điểm và không đạt', async ({ request }) => {
  const s = await seedQuizLesson();
  const instructor = await login(request, s.instructorEmail);
  const student = await login(request, s.studentEmail);
  const quiz = await createAndPublishQuiz(request, instructor, s.lessonId, quizInput({ maxAttempts: 1 }));
  const id = await startAndGetId(request, student, quiz.id);
  const res = await submit(request, student, id, []);
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(body.score).toBe(0);
  expect(body.passed).toBe(false);
});

test('QZ-SC-02: đúng câu 3 điểm trên tổng 5 điểm → score 60, đạt', async ({ request }) => {
  const s = await seedQuizLesson();
  const instructor = await login(request, s.instructorEmail);
  const student = await login(request, s.studentEmail);
  const quiz = await createAndPublishQuiz(request, instructor, s.lessonId, quizInput({ maxAttempts: 1 }));
  const id = await startAndGetId(request, student, quiz.id);
  const res = await submit(request, student, id, firstQuestionCorrect(quiz));
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(body.score).toBe(60);
  expect(body.passed).toBe(true);
});

test('QZ-SC-03: câu nhiều đáp án chấm trọn câu, chọn thiếu hoặc sai đều 0 điểm', async ({ request }) => {
  const s = await seedQuizLesson();
  const instructor = await login(request, s.instructorEmail);
  const student = await login(request, s.studentEmail);
  const quiz = await createAndPublishQuiz(request, instructor, s.lessonId, multiQuizInput());
  const q = quiz.questions[0];

  // Lượt 1: chỉ chọn a (thiếu b) → 0 điểm
  const id1 = await startAndGetId(request, student, quiz.id);
  const first = await (await submit(request, student, id1, [{ questionId: q.id, selectedOptionIds: pickByText(q, ['a']) }])).json();
  expect(first.score).toBe(0);
  expect(first.passed).toBe(false);

  // Lượt 2: chọn đúng a và b → 100 điểm
  const id2 = await startAndGetId(request, student, quiz.id);
  const second = await (await submit(request, student, id2, [{ questionId: q.id, selectedOptionIds: pickByText(q, ['a', 'b']) }])).json();
  expect(second.score).toBe(100);
  expect(second.passed).toBe(true);
});

test('QZ-REV-01: chưa đạt và còn lượt thì không lộ đáp án', async ({ request }) => {
  const s = await seedQuizLesson();
  const instructor = await login(request, s.instructorEmail);
  const student = await login(request, s.studentEmail);
  const quiz = await createAndPublishQuiz(request, instructor, s.lessonId, quizInput({ maxAttempts: 3 }));
  const id = await startAndGetId(request, student, quiz.id);
  const body = await (await submit(request, student, id, [])).json();
  expect(body.answersRevealed).toBe(false);
  expect(JSON.stringify(body)).not.toContain('isCorrect');
});

test('QZ-REV-02: đạt thì lộ đáp án', async ({ request }) => {
  const s = await seedQuizLesson();
  const instructor = await login(request, s.instructorEmail);
  const student = await login(request, s.studentEmail);
  const quiz = await createAndPublishQuiz(request, instructor, s.lessonId, quizInput({ maxAttempts: 3 }));
  const id = await startAndGetId(request, student, quiz.id);
  const body = await (await submit(request, student, id, firstQuestionCorrect(quiz))).json();
  expect(body.passed).toBe(true);
  expect(body.answersRevealed).toBe(true);
});

test('QZ-REV-03: hết lượt mà không đạt thì lộ đáp án ở lượt cuối', async ({ request }) => {
  const s = await seedQuizLesson();
  const instructor = await login(request, s.instructorEmail);
  const student = await login(request, s.studentEmail);
  const quiz = await createAndPublishQuiz(request, instructor, s.lessonId, quizInput({ maxAttempts: 2 }));

  const id1 = await startAndGetId(request, student, quiz.id);
  const firstBody = await (await submit(request, student, id1, [])).json();
  expect(firstBody.answersRevealed).toBe(false);

  const id2 = await startAndGetId(request, student, quiz.id);
  const lastBody = await (await submit(request, student, id2, [])).json();
  expect(lastBody.passed).toBe(false);
  expect(lastBody.answersRevealed).toBe(true);
});

test('QZ-SUB-01: nộp lại cùng đáp án vẫn 200 và điểm không đổi', async ({ request }) => {
  const s = await seedQuizLesson();
  const instructor = await login(request, s.instructorEmail);
  const student = await login(request, s.studentEmail);
  const quiz = await createAndPublishQuiz(request, instructor, s.lessonId, quizInput({ maxAttempts: 2 }));
  const id = await startAndGetId(request, student, quiz.id);
  const answers = firstQuestionCorrect(quiz);
  const first = await submit(request, student, id, answers);
  const again = await submit(request, student, id, answers);
  expect(first.status()).toBe(200);
  expect(again.status()).toBe(200);
  expect((await again.json()).score).toBe((await first.json()).score);
});

test('QZ-SUB-02: nộp lại đáp án khác bị 409 và dữ liệu đã lưu không đổi', async ({ request }) => {
  const s = await seedQuizLesson();
  const instructor = await login(request, s.instructorEmail);
  const student = await login(request, s.studentEmail);
  const quiz = await createAndPublishQuiz(request, instructor, s.lessonId, quizInput({ maxAttempts: 2 }));
  const id = await startAndGetId(request, student, quiz.id);
  const first = await (await submit(request, student, id, firstQuestionCorrect(quiz))).json();
  expect((await submit(request, student, id, [])).status()).toBe(409);
  const saved = await (await request.get(`${API}/submissions/${id}`, { headers: auth(student) })).json();
  expect(saved.score).toBe(first.score);
  expect(saved.submittedAt).toBe(first.submittedAt);
});

test('QZ-SUB-03: nộp đồng thời hai request cùng đáp án đều 200, điểm khớp nhau', async ({ request }) => {
  const s = await seedQuizLesson();
  const instructor = await login(request, s.instructorEmail);
  const student = await login(request, s.studentEmail);
  const quiz = await createAndPublishQuiz(request, instructor, s.lessonId, quizInput({ maxAttempts: 2 }));
  const id = await startAndGetId(request, student, quiz.id);
  const answers = firstQuestionCorrect(quiz);
  const [r1, r2] = await Promise.all([submit(request, student, id, answers), submit(request, student, id, answers)]);
  expect(r1.status()).toBe(200);
  expect(r2.status()).toBe(200);
  expect((await r1.json()).score).toBe((await r2.json()).score);
});

test('QZ-AUTH-03: sửa quiz khi đã có bài nộp bị 409', async ({ request }) => {
  const s = await seedQuizLesson();
  const instructor = await login(request, s.instructorEmail);
  const student = await login(request, s.studentEmail);
  const quiz = await createAndPublishQuiz(request, instructor, s.lessonId, quizInput({ maxAttempts: 2 }));
  const id = await startAndGetId(request, student, quiz.id);
  expect((await submit(request, student, id, [])).status()).toBe(200);
  const res = await request.put(`${API}/quizzes/${quiz.id}`, {
    headers: auth(instructor),
    data: quizInput({ maxAttempts: 2 }),
  });
  expect(res.status()).toBe(409);
});
test('QZ-SC-04: chọn thêm đáp án sai trong câu nhiều đáp án → 0 điểm', async ({ request }) => {
  const s = await seedQuizLesson();
  const instructor = await login(request, s.instructorEmail);
  const student = await login(request, s.studentEmail);
  const quiz = await createAndPublishQuiz(request, instructor, s.lessonId, { ...multiQuizInput(), maxAttempts: 1 });
  const q = quiz.questions[0];

  const id = await startAndGetId(request, student, quiz.id);
  const body = await (await submit(request, student, id, [{ questionId: q.id, selectedOptionIds: pickByText(q, ['a', 'b', 'c']) }])).json();
  expect(body.score).toBe(0);
  expect(body.passed).toBe(false);
});