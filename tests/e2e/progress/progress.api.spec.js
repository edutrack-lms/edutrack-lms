// tests/e2e/progress/progress.api.spec.js
// QA-VIDEO-01 — Progress API (contract #89), BE-PROGRESS-01 = PR #100
// Trạng thái: mọi kết quả pass hiện tại là PASS-LOCAL => KHÔNG tính là evidence (chỉ PASS-CI + SHA mới tính).
//
// Seed: user qua insertUser (DB helper), course qua insertCourse, module qua API,
// lesson + video_assets INSERT thẳng SQL (không phụ thuộc PR #98), enroll qua API.
// Chạy từ thư mục tests/:  npx playwright test e2e/progress/progress.api.spec.js
import { randomUUID } from 'node:crypto';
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

/** Fail kèm response body để biết backend đòi field gì. */
async function expectOk(res, label) {
  if (res.status() >= 300) {
    const body = await res.text();
    throw new Error(`${label} thất bại: HTTP ${res.status()} — ${body}`);
  }
}

const uniq = () => `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
const auth = (token) => ({ Authorization: `Bearer ${token}` });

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

/** ASSUMPTION: tên bảng/cột lesson_progress — chờ #96 của Tú xác nhận. */
async function getProgressRows(studentId, lessonId) {
  const db = await getDbClient();
  try {
    const r = await db.query(
      'SELECT * FROM lesson_progress WHERE student_id = $1 AND lesson_id = $2',
      [studentId, lessonId],
    );
    return r.rows;
  } finally {
    await db.end?.();
  }
}

/** Seed: course published + module + 1 video lesson (duration) + enroll student. */
async function seedProgressContext(request, { duration = 600, enroll = true } = {}) {
  const instructor = await loginAs(request, 'instructor', 'qa_owner');
  const student = await loginAs(request, 'student', 'qa_student');
  const outsider = await loginAs(request, 'student', 'qa_outsider');
  const admin = await loginAs(request, 'admin', 'qa_admin');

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
      data: { title: 'Module 1', orderIndex: 0 }, // orderIndex bắt buộc, thiếu => 400 INVALID_REQUEST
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

    if (enroll) {
      const e = await request.post(ROUTES.enroll(courseId), { headers: auth(student.token) });
      await expectOk(e, 'enroll');
    }
  } finally {
    await db.end?.();
  }
  return { instructor, student, outsider, admin, courseId, lessonId, duration };
}

const post = (request, ctx, token, data) =>
  request.post(ROUTES.progress(ctx.lessonId), { headers: auth(token), data });

/* ================================ TESTS ================================ */

test.describe('Progress API — completed threshold (duration=600)', () => {
  let ctx;
  test.beforeEach(async ({ request }) => {
    ctx = await seedProgressContext(request, { duration: 600 });
  });

  // [PG-01..03, PG-16] 539 KHÔNG được làm tròn thành completed
  const boundary = [
    { watched: 538, completed: false },
    { watched: 539, completed: false },
    { watched: 540, completed: true },
    { watched: 541, completed: true },
    { watched: 600, completed: true },
  ];
  for (const c of boundary) {
    test(`watched=${c.watched} => completed=${c.completed}`, async ({ request }) => {
      const res = await post(request, ctx, ctx.student.token, { watchedSeconds: c.watched });
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body.completed).toBe(c.completed);
      expect(body.lastPosition).toBe(c.watched);
    });
  }

  // Shape tách làm 2 để lệch `lessonId` không che kết quả kiểm kiểu dữ liệu.
  test('response có percent/completed/lastPosition đúng kiểu', async ({ request }) => {
    const res = await post(request, ctx, ctx.student.token, { watchedSeconds: 100 });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(typeof body.percent).toBe('number');
    expect(typeof body.completed).toBe('boolean');
    expect(Number.isInteger(body.lastPosition)).toBe(true);
  });

  // CẦN ĐỐI CHIẾU docs/openapi-spec.yaml: backend hiện KHÔNG trả lessonId
  // ({percent, completed, lastPosition}). Nếu OpenAPI #89 có lessonId => giữ test, comment lên PR #100.
  // Nếu OpenAPI không có => xóa test này.
  test.fixme('response có lessonId (contract #89 — cần đối chiếu OpenAPI)', async ({ request }) => {
    const res = await post(request, ctx, ctx.student.token, { watchedSeconds: 100 });
    expect(res.status()).toBe(200);
    expect(await res.json()).toHaveProperty('lessonId', ctx.lessonId);
  });

  // [PG-04]
  test('552 rồi 60 => percent=92, completed=true, lastPosition=60', async ({ request }) => {
    await post(request, ctx, ctx.student.token, { watchedSeconds: 552 });
    const res = await post(request, ctx, ctx.student.token, { watchedSeconds: 60 });
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ percent: 92, completed: true, lastPosition: 60 });
  });

  // [PG-06]
  test('percent không giảm khi tua ngược (300 -> 100)', async ({ request }) => {
    const first = await (await post(request, ctx, ctx.student.token, { watchedSeconds: 300 })).json();
    const second = await (await post(request, ctx, ctx.student.token, { watchedSeconds: 100 })).json();
    expect(second.percent).toBeGreaterThanOrEqual(first.percent);
    expect(second.lastPosition).toBe(100);
  });

  // [PG-23]
  test('gửi cùng giá trị 2 lần => 1 row, kết quả giống nhau', async ({ request }) => {
    const a = await (await post(request, ctx, ctx.student.token, { watchedSeconds: 200 })).json();
    const b = await (await post(request, ctx, ctx.student.token, { watchedSeconds: 200 })).json();
    expect(b).toEqual(a);
    expect(await getProgressRows(ctx.student.user.id, ctx.lessonId)).toHaveLength(1);
  });
});

test.describe('Progress API — validation', () => {
  let ctx;
  test.beforeEach(async ({ request }) => {
    ctx = await seedProgressContext(request);
  });

  // [PG-12]
  test('601 => 400 INVALID_PROGRESS và không ghi DB', async ({ request }) => {
    const res = await post(request, ctx, ctx.student.token, { watchedSeconds: 601 });
    expect(res.status()).toBe(400);
    await assertErrorShape(res, 400);
    expect((await res.json()).code).toBe('INVALID_PROGRESS');
    expect(await getProgressRows(ctx.student.user.id, ctx.lessonId)).toHaveLength(0);
  });

  // [PG-11a..e]
  const invalid = [
    ['số âm', { watchedSeconds: -1 }],
    ['thập phân', { watchedSeconds: 10.5 }],
    ['chữ', { watchedSeconds: 'abc' }],
    ['thiếu field', {}],
    ['null', { watchedSeconds: null }],
    // chuỗi số "100": chờ Quân xác nhận có coerce không rồi mới thêm
  ];
  for (const [name, payload] of invalid) {
    test(`payload ${name} => 400, không ghi DB`, async ({ request }) => {
      const res = await post(request, ctx, ctx.student.token, payload);
      expect(res.status()).toBe(400);
      await assertErrorShape(res, 400);
      expect(await getProgressRows(ctx.student.user.id, ctx.lessonId)).toHaveLength(0);
    });
  }

  // [PG-13]
  test('lessonId không tồn tại => 404', async ({ request }) => {
    const res = await request.post(ROUTES.progress(randomUUID()), {
      headers: auth(ctx.student.token),
      data: { watchedSeconds: 10 },
    });
    expect(res.status()).toBe(404);
    await assertErrorShape(res, 404);
  });

  // [PG-13b] backend validate định dạng UUID trước khi tìm lesson (đã thấy: UUID toàn số 0 => 400)
  test('lessonId sai định dạng => 400', async ({ request }) => {
    const res = await request.post(ROUTES.progress('not-a-uuid'), {
      headers: auth(ctx.student.token),
      data: { watchedSeconds: 10 },
    });
    expect(res.status()).toBe(400);
    await assertErrorShape(res, 400);
  });
});

test.describe('Progress API — authn/authz', () => {
  let ctx;
  test.beforeEach(async ({ request }) => {
    ctx = await seedProgressContext(request);
  });

  // [PG-10]
  test('không token => 401', async ({ request }) => {
    const res = await request.post(ROUTES.progress(ctx.lessonId), { data: { watchedSeconds: 10 } });
    expect(res.status()).toBe(401);
  });

  test('token sai => 401', async ({ request }) => {
    const res = await post(request, ctx, 'invalid.token.value', { watchedSeconds: 10 });
    expect(res.status()).toBe(401);
  });

  // [PG-07]
  test('student chưa enroll => 403, không ghi row', async ({ request }) => {
    const res = await post(request, ctx, ctx.outsider.token, { watchedSeconds: 10 });
    expect(res.status()).toBe(403);
    await assertErrorShape(res, 403);
    expect(await getProgressRows(ctx.outsider.user.id, ctx.lessonId)).toHaveLength(0);
  });

  // [PG-08]
  test('instructor owner => 403', async ({ request }) => {
    const res = await post(request, ctx, ctx.instructor.token, { watchedSeconds: 10 });
    expect(res.status()).toBe(403);
    await assertErrorShape(res, 403);
  });

  // [PG-09]
  test('admin => 403', async ({ request }) => {
    const res = await post(request, ctx, ctx.admin.token, { watchedSeconds: 10 });
    expect(res.status()).toBe(403);
    await assertErrorShape(res, 403);
  });
});

test.describe('Progress API — pending / blocked', () => {
  test.fixme('PG-15: gửi thừa totalSeconds — BLOCKED-BY-DECISION Q1', async () => {});
  test.fixme('PG-17: video processing/failed — BLOCKED-BY-DECISION Q2', async () => {});
  test.fixme('PG-18: lesson type quiz — BLOCKED-BY-DECISION Q12', async () => {});
  test.fixme('PG-12c: watchedSeconds=0 — BLOCKED-BY-DECISION Q13', async () => {});
  test.fixme('PG-14: request đồng thời, đúng 1 row — BLOCKED-BY-DECISION Q15', async () => {});
  test.fixme('PG-25: percent làm tròn thế nào (539 => 89.83?) — BLOCKED-BY-DECISION Q7', async () => {});
  test.skip('PG-19: SEC-03 student A/B — PENDING #93 (Course Detail progress)', async () => {});
  test.skip('PG-24: enroll khóa A, lesson khóa B => 403 — TODO seed course thứ 2', async () => {});
  test.skip('PG-20/21: duration 100/1000/7/11/333 — TODO tham số hóa seed', async () => {});
});