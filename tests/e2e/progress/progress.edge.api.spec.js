// tests/e2e/progress/progress.edge.api.spec.js
// QA-VIDEO-01 — Progress API: các case biên đã hết bị chặn nhờ đọc code #100 (progress.service.js).
// LƯU Ý: kỳ vọng dưới đây phản ánh implementation của #100; hợp đồng #89 chưa nói rõ => cần Quân xác nhận
// (xem câu hỏi đã gửi/soạn trên PR #100). Mọi kết quả chỉ là PASS-LOCAL, KHÔNG phải evidence.
//
// TODO: tách ADAPTER dùng chung với progress.api.spec.js sau khi #100 merge (hiện cố ý sao chép).
import { test, expect } from '@playwright/test';
import bcrypt from 'bcryptjs';
import { getDbClient, insertUser, insertCourse } from '../helpers/db.js';
import { assertErrorShape } from '../helpers/assertions.js';

/* ============================== ADAPTER ============================== */

const PASSWORD = 'password123';
let passwordHash;

test.beforeAll(async () => {
  passwordHash = await bcrypt.hash(PASSWORD, 12);
});

const ROUTES = {
  login: '/api/v1/auth/login',
  createModule: (courseId) => `/api/v1/courses/${courseId}/modules`,
  enroll: (courseId) => `/api/v1/courses/${courseId}/enroll`,
  progress: (lessonId) => `/api/v1/lessons/${lessonId}/progress`,
};

const uniq = () => `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
const auth = (token) => ({ Authorization: `Bearer ${token}` });

async function expectOk(res, label) {
  if (res.status() >= 300) {
    throw new Error(`${label} thất bại: HTTP ${res.status()} — ${await res.text()}`);
  }
}

/** Chạy 1 câu SQL với client được đóng gọn gàng. */
async function sql(text, params = []) {
  const db = await getDbClient();
  try {
    return await db.query(text, params);
  } finally {
    await db.end?.();
  }
}

async function loginAs(request, role, emailPrefix) {
  const email = `${emailPrefix}-${uniq()}@example.com`;
  let user;
  const db = await getDbClient();
  try {
    user = await insertUser(db, { name: `${role} seed`, email, passwordHash, role });
  } finally {
    await db.end?.();
  }
  const res = await request.post(ROUTES.login, { data: { email, password: PASSWORD } });
  expect(res.status(), `login phải thành công cho role ${role}`).toBe(200);
  const { accessToken } = await res.json();
  return { token: accessToken, user };
}

async function getProgressRows(studentId, lessonId) {
  const r = await sql('SELECT * FROM lesson_progress WHERE student_id = $1 AND lesson_id = $2', [studentId, lessonId]);
  return r.rows;
}

async function seedContext(request, { duration = 600 } = {}) {
  const instructor = await loginAs(request, 'instructor', 'qa_owner');
  const student = await loginAs(request, 'student', 'qa_student');

  let courseId;
  let lessonId;
  const db = await getDbClient();
  try {
    const course = await insertCourse(db, {
      instructorId: instructor.user.id,
      title: `QA course ${uniq()}`,
      status: 'published',
    });
    courseId = course.id;

    const m = await request.post(ROUTES.createModule(courseId), {
      headers: auth(instructor.token),
      data: { title: 'Module 1', orderIndex: 0 },
    });
    await expectOk(m, 'tạo module');
    const moduleId = (await m.json()).id;

    const lessonRes = await db.query(
      `INSERT INTO lessons (module_id, title, type, order_index)
       VALUES ($1, 'Video 1', 'video', 0) RETURNING id`,
      [moduleId],
    );
    lessonId = lessonRes.rows[0].id;

    await db.query(
      `INSERT INTO video_assets (lesson_id, storage_url, duration, status)
       VALUES ($1, 'https://example.test/qa-video.mp4', $2, 'ready')`,
      [lessonId, duration],
    );

    const e = await request.post(ROUTES.enroll(courseId), { headers: auth(student.token) });
    await expectOk(e, 'enroll');
  } finally {
    await db.end?.();
  }
  return { instructor, student, courseId, lessonId, duration };
}

const post = (request, ctx, token, data) =>
  request.post(ROUTES.progress(ctx.lessonId), { headers: auth(token), data });

/* ================================ TESTS ================================ */

test.describe('Progress API — percent & giá trị biên (duration=600)', () => {
  let ctx;
  test.beforeEach(async ({ request }) => {
    ctx = await seedContext(request, { duration: 600 });
  });

  // [PG-25] percent là số thập phân làm tròn 2 chữ số (Q7 — theo code #100)
  for (const c of [
    { watched: 100, percent: 16.67, completed: false },
    { watched: 539, percent: 89.83, completed: false },
    { watched: 541, percent: 90.17, completed: true },
    { watched: 600, percent: 100, completed: true },
  ]) {
    test(`percent: watched=${c.watched} => ${c.percent}`, async ({ request }) => {
      const res = await post(request, ctx, ctx.student.token, { watchedSeconds: c.watched });
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body.percent).toBe(c.percent);
      expect(body.completed).toBe(c.completed);
    });
  }

  // [PG-12c] watchedSeconds=0 hợp lệ (Q13 — theo code #100)
  test('watchedSeconds=0 => 200, percent=0, completed=false, lastPosition=0', async ({ request }) => {
    const res = await post(request, ctx, ctx.student.token, { watchedSeconds: 0 });
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ percent: 0, completed: false, lastPosition: 0 });
  });

  // [PG-15] field thừa bị bỏ qua (Q1 — theo code #100)
  test('gửi thừa totalSeconds/studentId => bỏ qua, kết quả tính theo duration trong DB', async ({ request }) => {
    const res = await post(request, ctx, ctx.student.token, {
      watchedSeconds: 100,
      totalSeconds: 9999,
      studentId: '00000000-0000-4000-8000-000000000000',
    });
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ percent: 16.67, completed: false, lastPosition: 100 });
    expect(await getProgressRows(ctx.student.user.id, ctx.lessonId)).toHaveLength(1);
  });

  // Payload không hợp lệ bổ sung (theo validateProgressInput) — phải trả 400 INVALID_PROGRESS
  for (const [name, payload] of [
    ['body là mảng', [100]],
    ['số nguyên vượt giới hạn INTEGER (2147483648)', { watchedSeconds: 2147483648 }],
  ]) {
    test(`payload ${name} => 400 INVALID_PROGRESS, không ghi DB`, async ({ request }) => {
      const res = await post(request, ctx, ctx.student.token, payload);
      const body = await assertErrorShape(res, 400);
      expect(body.code).toBe('INVALID_PROGRESS');
      expect(await getProgressRows(ctx.student.user.id, ctx.lessonId)).toHaveLength(0);
    });
  }

  // [PG-14] request đồng thời (Q15 — theo code: khóa enrollment FOR UPDATE, percent=GREATEST)
  test('5 request đồng thời => 200 hết, đúng 1 row, percent = giá trị lớn nhất', async ({ request }) => {
    const sent = [100, 300, 552, 200, 541];
    const results = await Promise.all(sent.map((w) => post(request, ctx, ctx.student.token, { watchedSeconds: w })));
    for (const r of results) expect(r.status()).toBe(200);
    const rows = await getProgressRows(ctx.student.user.id, ctx.lessonId);
    expect(rows).toHaveLength(1);
    expect(Number(rows[0].percent)).toBe(92); // 552/600
    expect(rows[0].completed).toBe(true);
    // lastPosition = request xử lý sau cùng => chỉ khẳng định nó là một trong các giá trị đã gửi
    expect(sent).toContain(rows[0].last_position);
  });
});

test.describe('Progress API — duration lớn (PG-21, duration=100000)', () => {
  let ctx;
  test.beforeEach(async ({ request }) => {
    ctx = await seedContext(request, { duration: 100000 });
  });

  // [PG-21] 89999/100000 => percent làm tròn 90 nhưng chưa completed (89999*10 < 100000*9)
  test('watched 89999 => percent 90, completed false', async ({ request }) => {
    const res = await post(request, ctx, ctx.student.token, { watchedSeconds: 89999 });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.percent).toBe(90);
    expect(body.completed).toBe(false);
  });

  // [PG-21] 90000/100000 => completed true
  test('watched 90000 => percent 90, completed true', async ({ request }) => {
    const res = await post(request, ctx, ctx.student.token, { watchedSeconds: 90000 });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.percent).toBe(90);
    expect(body.completed).toBe(true);
  });
});

test.describe('Progress API — điều kiện lesson/enrollment/video (theo code #100)', () => {
  let ctx;
  test.beforeEach(async ({ request }) => {
    ctx = await seedContext(request);
  });

  // [PG-17] video chưa sẵn sàng
  for (const status of ['processing', 'failed']) {
    test(`video ${status} => 400 INVALID_PROGRESS, không ghi DB`, async ({ request }) => {
      await sql("UPDATE video_assets SET status = $1 WHERE lesson_id = $2", [status, ctx.lessonId]);
      const res = await post(request, ctx, ctx.student.token, { watchedSeconds: 10 });
      expect(res.status()).toBe(400);
      await assertErrorShape(res, 400);
      expect((await res.json()).code).toBe('INVALID_PROGRESS');
      expect(await getProgressRows(ctx.student.user.id, ctx.lessonId)).toHaveLength(0);
    });
  }

  // [PG-18] lesson không phải video (Q12) — ASSUMPTION: DB cho phép đổi type sang 'quiz'
  test('lesson type quiz => 400 INVALID_PROGRESS, không ghi DB', async ({ request }) => {
    await sql("UPDATE lessons SET type = 'quiz' WHERE id = $1", [ctx.lessonId]);
    const res = await post(request, ctx, ctx.student.token, { watchedSeconds: 10 });
    expect(res.status()).toBe(400);
    expect((await res.json()).code).toBe('INVALID_PROGRESS');
    expect(await getProgressRows(ctx.student.user.id, ctx.lessonId)).toHaveLength(0);
  });

  // enrollment dropped => 403
  test('enrollment dropped => 403, không ghi row', async ({ request }) => {
    await sql("UPDATE enrollments SET status = 'dropped' WHERE student_id = $1 AND course_id = $2", [
      ctx.student.user.id,
      ctx.courseId,
    ]);
    const res = await post(request, ctx, ctx.student.token, { watchedSeconds: 10 });
    expect(res.status()).toBe(403);
    await assertErrorShape(res, 403);
    expect(await getProgressRows(ctx.student.user.id, ctx.lessonId)).toHaveLength(0);
  });

  // course không published => 404 (code coi như không tìm thấy lesson)
  test('course draft => 404, không ghi row', async ({ request }) => {
    await sql("UPDATE courses SET status = 'draft' WHERE id = $1", [ctx.courseId]);
    const res = await post(request, ctx, ctx.student.token, { watchedSeconds: 10 });
    expect(res.status()).toBe(404);
    await assertErrorShape(res, 404);
    expect(await getProgressRows(ctx.student.user.id, ctx.lessonId)).toHaveLength(0);
  });
});