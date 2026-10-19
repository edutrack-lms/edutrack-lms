// tests/e2e/quiz/quiz.security-dashboard.api.spec.js
// QA-QUIZ-01 / Sprint 5 (D2): ATT (start đồng thời, resume, hết lượt), SEC (phân quyền), DASH (analytics).
// Mỗi test tự seed dữ liệu riêng.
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

async function makeUser(role, prefix) {
  const tag = uniq();
  const email = `${prefix}-${tag}@example.com`;
  const u = await insertUser(db, { name: `${prefix} ${tag}`, email, passwordHash, role });
  return { id: u.id, email };
}

// Khóa học published, một lesson quiz. Owner và các student đã enroll; outsider thì không.
async function seedClass({ students = 2 } = {}) {
  const owner = await makeUser('instructor', 'qz-owner');
  const otherInstructor = await makeUser('instructor', 'qz-other');
  const admin = await makeUser('admin', 'qz-admin');
  const outsider = await makeUser('student', 'qz-outsider');
  const list = [];
  for (let i = 0; i < students; i++) list.push(await makeUser('student', `qz-st${i}`));

  const course = await insertCourse(db, { instructorId: owner.id, title: `QZ class ${uniq()}`, status: 'published' });
  const mod = await insertModule(db, { courseId: course.id, title: 'M1', orderIndex: 0 });
  const lesson = await insertLesson(db, { moduleId: mod.id, title: 'Quiz 1', type: 'quiz', orderIndex: 0, required: true });
  for (const s of list) await insertEnrollment(db, { studentId: s.id, courseId: course.id });

  return { courseId: course.id, lessonId: lesson.id, owner, otherInstructor, admin, outsider, students: list };
}

// Hai câu: câu 1 (3 điểm) và câu 2 (2 điểm). Chỉ đúng câu 1 thì score = 60.
function quizInput({ maxAttempts = 2 } = {}) {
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

async function createAndPublish(request, token, lessonId, input) {
  const created = await request.post(`${API}/lessons/${lessonId}/quiz`, { headers: auth(token), data: input });
  expect(created.status()).toBe(201);
  const quiz = await created.json();
  const published = await request.post(`${API}/quizzes/${quiz.id}/publish`, { headers: auth(token) });
  expect(published.status()).toBe(200);
  return quiz;
}

function startAttempt(request, token, quizId) {
  return request.post(`${API}/quizzes/${quizId}/attempts`, { headers: auth(token) });
}

async function startAndGetId(request, token, quizId) {
  const res = await startAttempt(request, token, quizId);
  expect(res.status()).toBeLessThan(300);
  return (await res.json()).id;
}

function submit(request, token, submissionId, answers) {
  return request.post(`${API}/submissions/${submissionId}/submit`, { headers: auth(token), data: { answers } });
}

const firstQuestionCorrect = (quiz) => {
  const q = quiz.questions[0];
  return [{ questionId: q.id, selectedOptionIds: q.options.filter((o) => o.isCorrect).map((o) => o.id) }];
};

async function countAttempts(studentId, quizId) {
  const r = await db.query('SELECT count(*)::int AS n FROM submissions WHERE quiz_id = $1 AND student_id = $2', [quizId, studentId]);
  return r.rows[0].n;
}

/* ============================== ATT ============================== */

test('ATT-02: hai request start đồng thời chỉ tạo đúng một lượt, cùng id', async ({ request }) => {
  const s = await seedClass();
  const owner = await login(request, s.owner.email);
  const st = await login(request, s.students[0].email);
  const quiz = await createAndPublish(request, owner, s.lessonId, quizInput({ maxAttempts: 2 }));

  const [a, b] = await Promise.all([startAttempt(request, st, quiz.id), startAttempt(request, st, quiz.id)]);
  expect(a.status()).toBeLessThan(300);
  expect(b.status()).toBeLessThan(300);
  expect((await a.json()).id).toBe((await b.json()).id);
  expect(await countAttempts(s.students[0].id, quiz.id)).toBe(1);
});

test('ATT-03: đang có lượt in_progress thì start lại trả đúng lượt đó, không tạo lượt mới', async ({ request }) => {
  const s = await seedClass();
  const owner = await login(request, s.owner.email);
  const st = await login(request, s.students[0].email);
  const quiz = await createAndPublish(request, owner, s.lessonId, quizInput({ maxAttempts: 2 }));

  const first = await startAndGetId(request, st, quiz.id);
  const again = await startAttempt(request, st, quiz.id);
  expect(again.status()).toBe(200);
  expect((await again.json()).id).toBe(first);
  expect(await countAttempts(s.students[0].id, quiz.id)).toBe(1);
});

test('ATT-04: hết lượt thì start bị 403 ATTEMPTS_EXHAUSTED và không tạo thêm bài', async ({ request }) => {
  const s = await seedClass();
  const owner = await login(request, s.owner.email);
  const st = await login(request, s.students[0].email);
  const quiz = await createAndPublish(request, owner, s.lessonId, quizInput({ maxAttempts: 1 }));

  const id = await startAndGetId(request, st, quiz.id);
  expect((await submit(request, st, id, [])).status()).toBe(200);

  const res = await startAttempt(request, st, quiz.id);
  expect(res.status()).toBe(403);
  expect((await res.json()).code).toBe('ATTEMPTS_EXHAUSTED');
  expect(await countAttempts(s.students[0].id, quiz.id)).toBe(1);
});

/* ============================== SEC ============================== */

test('SEC-01: student B không đọc được bài nộp của student A', async ({ request }) => {
  const s = await seedClass();
  const owner = await login(request, s.owner.email);
  const a = await login(request, s.students[0].email);
  const b = await login(request, s.students[1].email);
  const quiz = await createAndPublish(request, owner, s.lessonId, quizInput());
  const id = await startAndGetId(request, a, quiz.id);
  expect((await submit(request, a, id, [])).status()).toBe(200);

  const res = await request.get(`${API}/submissions/${id}`, { headers: auth(b) });
  expect(res.status()).toBe(403);
});

test('SEC-02: student B không nộp được bài của student A', async ({ request }) => {
  const s = await seedClass();
  const owner = await login(request, s.owner.email);
  const a = await login(request, s.students[0].email);
  const b = await login(request, s.students[1].email);
  const quiz = await createAndPublish(request, owner, s.lessonId, quizInput());
  const id = await startAndGetId(request, a, quiz.id);

  const res = await submit(request, b, id, firstQuestionCorrect(quiz));
  expect(res.status()).toBe(403);
  expect(await countAttempts(s.students[0].id, quiz.id)).toBe(1);
  const saved = await (await request.get(`${API}/submissions/${id}`, { headers: auth(a) })).json();
  expect(saved.status).toBe('in_progress');
});

test('SEC-03: giảng viên không phải owner không sửa được quiz (403)', async ({ request }) => {
  const s = await seedClass();
  const owner = await login(request, s.owner.email);
  const other = await login(request, s.otherInstructor.email);
  const quiz = await createAndPublish(request, owner, s.lessonId, quizInput());

  const res = await request.put(`${API}/quizzes/${quiz.id}`, { headers: auth(other), data: quizInput() });
  expect(res.status()).toBe(403);
});

test('SEC-04: học viên chưa enroll không start được (403)', async ({ request }) => {
  const s = await seedClass();
  const owner = await login(request, s.owner.email);
  const outsider = await login(request, s.outsider.email);
  const quiz = await createAndPublish(request, owner, s.lessonId, quizInput());

  const res = await startAttempt(request, outsider, quiz.id);
  expect(res.status()).toBe(403);
});

test('SEC-05: giảng viên không được làm bài (403)', async ({ request }) => {
  const s = await seedClass();
  const owner = await login(request, s.owner.email);
  const quiz = await createAndPublish(request, owner, s.lessonId, quizInput());

  const res = await startAttempt(request, owner, quiz.id);
  expect(res.status()).toBe(403);
});

test('SEC-06: không có token thì start bị 401', async ({ request }) => {
  const s = await seedClass();
  const owner = await login(request, s.owner.email);
  const quiz = await createAndPublish(request, owner, s.lessonId, quizInput());

  const res = await request.post(`${API}/quizzes/${quiz.id}/attempts`);
  expect(res.status()).toBe(401);
});

/* ============================== DASH ============================== */

test('DASH-01: analytics của owner tính đúng điểm trung bình và tỉ lệ đạt', async ({ request }) => {
  const s = await seedClass({ students: 2 });
  const owner = await login(request, s.owner.email);
  const a = await login(request, s.students[0].email);
  const b = await login(request, s.students[1].email);
  const quiz = await createAndPublish(request, owner, s.lessonId, quizInput({ maxAttempts: 2 }));

  // student A đạt 60, student B không làm đúng câu nào (0)
  const idA = await startAndGetId(request, a, quiz.id);
  expect((await submit(request, a, idA, firstQuestionCorrect(quiz))).status()).toBe(200);
  const idB = await startAndGetId(request, b, quiz.id);
  expect((await submit(request, b, idB, [])).status()).toBe(200);

  const res = await request.get(`${API}/courses/${s.courseId}/analytics`, { headers: auth(owner) });
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(body.totalStudents).toBe(2);
  expect(body.submittedStudentQuizPairs).toBe(2);
  expect(body.averageScore).toBe(30);
  expect(body.passRate).toBe(50);

  const itemA = body.items.find((i) => i.studentId === s.students[0].id);
  expect(itemA.averageScore).toBe(60);
  expect(itemA.passRate).toBe(100);
});

test('DASH-02: giảng viên khác và học viên không xem được analytics (403), khách không có token thì 401', async ({ request }) => {
  const s = await seedClass();
  const owner = await login(request, s.owner.email);
  const other = await login(request, s.otherInstructor.email);
  const st = await login(request, s.students[0].email);
  await createAndPublish(request, owner, s.lessonId, quizInput());
  const url = `${API}/courses/${s.courseId}/analytics`;

  expect((await request.get(url, { headers: auth(other) })).status()).toBe(403);
  expect((await request.get(url, { headers: auth(st) })).status()).toBe(403);
  expect((await request.get(url)).status()).toBe(401);
});

test('DASH-03: admin xem được analytics của khóa học bất kỳ', async ({ request }) => {
  const s = await seedClass();
  const owner = await login(request, s.owner.email);
  const admin = await login(request, s.admin.email);
  await createAndPublish(request, owner, s.lessonId, quizInput());

  const res = await request.get(`${API}/courses/${s.courseId}/analytics`, { headers: auth(admin) });
  expect(res.status()).toBe(200);
  expect((await res.json()).totalStudents).toBe(2);
});