// tests/e2e/progress/progress.course-detail.api.spec.js
// QA-VIDEO-01 — Resume progress trong Course Detail (BE-PROGRESS-02, issue #93, PR #101)
// Trạng thái: PASS-LOCAL (nếu có) KHÔNG phải evidence — chỉ PASS-CI + SHA mới tính.
// Nguồn: backend/COURSE_PROGRESS.md (PR #101). Chưa đối chiếu docs/openapi-spec.yaml.
//
// ASSUMPTION cần xác nhận khi chạy lần đầu (xem response thật của GET Course Detail):
//  A1. Lesson nằm đâu đó trong body (modules[].lessons[]), có field `id` và `progress`.
//      Helper findById() tìm đệ quy theo id nên không phụ thuộc tên mảng.
//  A2. GET /api/v1/courses/{courseId} trả 200 cho khách với course published (public outline).
//
// TODO: tách ADAPTER dùng chung với progress.api.spec.js sau khi #100 merge (hiện cố ý sao chép
// để không đụng file đã commit).
import { test, expect } from '@playwright/test';
import bcrypt from 'bcryptjs';
import { getDbClient, insertUser, insertCourse } from '../helpers/db.js';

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
  courseDetail: (courseId) => `/api/v1/courses/${courseId}`,
};

async function expectOk(res, label) {
  if (res.status() >= 300) {
    throw new Error(`${label} thất bại: HTTP ${res.status()} — ${await res.text()}`);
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

/** Course published + module + 1 video lesson (ready, duration) + studentA đã enroll. studentB, outsider chưa. */
async function seedContext(request, { duration = 600 } = {}) {
  const instructor = await loginAs(request, 'instructor', 'qa_owner');
  const studentA = await loginAs(request, 'student', 'qa_student_a');
  const studentB = await loginAs(request, 'student', 'qa_student_b');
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

    const e = await request.post(ROUTES.enroll(courseId), { headers: auth(studentA.token) });
    await expectOk(e, 'enroll student A');
  } finally {
    await db.end?.();
  }
  return { instructor, studentA, studentB, outsider, admin, courseId, lessonId, duration };
}

const postProgress = (request, ctx, token, watchedSeconds) =>
  request.post(ROUTES.progress(ctx.lessonId), { headers: auth(token), data: { watchedSeconds } });

const getDetail = (request, ctx, token, query = '') =>
  request.get(`${ROUTES.courseDetail(ctx.courseId)}${query}`, token ? { headers: auth(token) } : {});

/** Tìm đệ quy object có id === target (ASSUMPTION A1). */
function findById(node, id) {
  if (node && typeof node === 'object') {
    if (node.id === id) return node;
    for (const v of Object.values(node)) {
      const hit = findById(v, id);
      if (hit) return hit;
    }
  }
  return null;
}

async function lessonProgress(request, ctx, token, query = '') {
  const res = await getDetail(request, ctx, token, query);
  expect(res.status(), 'GET Course Detail phải 200').toBe(200);
  const lesson = findById(await res.json(), ctx.lessonId);
  expect(lesson, `không tìm thấy lesson ${ctx.lessonId} trong response Course Detail`).not.toBeNull();
  return lesson.progress;
}

async function expectNoProgress(request, ctx, token) {
  const res = await getDetail(request, ctx, token);
  expect(res.status(), 'GET Course Detail phải 200').toBe(200);
  const lesson = findById(await res.json(), ctx.lessonId);
  expect(lesson, 'lesson vẫn phải có trong outline').toBeTruthy();
  // Đã xác nhận với Quân: progress phải là null, không chấp nhận thiếu field, không chấp nhận object
  expect(lesson.progress).toBeNull();
}
/* ================================ TESTS ================================ */

test.describe('Course Detail — resume progress của student đã enroll', () => {
  let ctx;
  test.beforeEach(async ({ request }) => {
    ctx = await seedContext(request);
  });

  test('chưa có progress => progress=null', async ({ request }) => {
    expect(await lessonProgress(request, ctx, ctx.studentA.token)).toBeNull();
  });

  // [PG-04 qua GET] 552 rồi tua về 60
  test('POST 552 rồi 60 => GET trả {percent:92, completed:true, lastPosition:60}', async ({ request }) => {
    await postProgress(request, ctx, ctx.studentA.token, 552);
    await postProgress(request, ctx, ctx.studentA.token, 60);
    const progress = await lessonProgress(request, ctx, ctx.studentA.token);
    expect(progress).toMatchObject({ percent: 92, completed: true, lastPosition: 60 });
    expect(typeof progress.percent).toBe('number'); // DECIMAL phải được chuyển thành JSON number
  });

  // [PG-01..03 qua GET] ngưỡng 90% không bị làm tròn
  for (const c of [
    { watched: 539, completed: false },
    { watched: 540, completed: true },
  ]) {
    test(`POST ${c.watched} => GET completed=${c.completed}, lastPosition=${c.watched}`, async ({ request }) => {
      await postProgress(request, ctx, ctx.studentA.token, c.watched);
      const progress = await lessonProgress(request, ctx, ctx.studentA.token);
      expect(progress.completed).toBe(c.completed);
      expect(progress.lastPosition).toBe(c.watched);
    });
  }

  // GET phải read-only: không tạo/sửa row
  test('GET không ghi DB (rows trước = rows sau)', async ({ request }) => {
    const setup = await postProgress(request, ctx, ctx.studentA.token, 300);
    expect(setup.status(), 'POST setup phải 200').toBe(200);
    const before = await getProgressRows(ctx.studentA.user.id, ctx.lessonId);
    expect(before, 'phải có đúng 1 row trước GET').toHaveLength(1);
    const r1 = await getDetail(request, ctx, ctx.studentA.token);
    expect(r1.status(), 'GET lần 1 phải 200').toBe(200);
    const r2 = await getDetail(request, ctx, ctx.studentA.token);
    expect(r2.status(), 'GET lần 2 phải 200').toBe(200);
    expect(await lessonProgress(request, ctx, ctx.studentA.token)).toEqual({ percent: 50, completed: false, lastPosition: 300 });
    const after = await getProgressRows(ctx.studentA.user.id, ctx.lessonId);
    expect(after).toEqual(before);
  });

  test('GET khi chưa có progress không tạo row mới', async ({ request }) => {
    const r = await getDetail(request, ctx, ctx.studentA.token);
    expect(r.status(), 'GET phải 200').toBe(200);
    expect(await getProgressRows(ctx.studentA.user.id, ctx.lessonId)).toHaveLength(0);
  });

  // Phân biệt null với record 0: đã POST 0 thì progress là object, không phải null
  test('đã POST 0 => progress là record 0, khác null', async ({ request }) => {
    const r = await postProgress(request, ctx, ctx.studentA.token, 0);
    expect(r.status(), 'POST 0 phải 200').toBe(200);
    expect(await lessonProgress(request, ctx, ctx.studentA.token)).toEqual({ percent: 0, completed: false, lastPosition: 0 });
  });
});

test.describe('Course Detail — cô lập dữ liệu giữa các student (SEC-03)', () => {
  let ctx;
  test.beforeEach(async ({ request }) => {
    ctx = await seedContext(request);
    // studentB cũng enroll để so sánh công bằng với studentA
    const e = await request.post(ROUTES.enroll(ctx.courseId), { headers: auth(ctx.studentB.token) });
    await expectOk(e, 'enroll student B');
  });

  // [PG-19]
  test('student B không thấy progress của student A', async ({ request }) => {
    const setup = await postProgress(request, ctx, ctx.studentA.token, 552);
    expect(setup.status(), 'setup POST của A phải 200').toBe(200);
    expect(await lessonProgress(request, ctx, ctx.studentB.token)).toBeNull();
    expect(await lessonProgress(request, ctx, ctx.studentA.token)).toMatchObject({ lastPosition: 552 });
  });

  test('lịch sử của A và B độc lập', async ({ request }) => {
    const a = await postProgress(request, ctx, ctx.studentA.token, 552);
    const b = await postProgress(request, ctx, ctx.studentB.token, 100);
    expect(a.status(), 'POST của A phải 200').toBe(200);
    expect(b.status(), 'POST của B phải 200').toBe(200);
    expect(await lessonProgress(request, ctx, ctx.studentA.token)).toMatchObject({ lastPosition: 552, completed: true });
    expect(await lessonProgress(request, ctx, ctx.studentB.token)).toMatchObject({ lastPosition: 100, completed: false });
  });

  // Identity chỉ lấy từ token, không từ request
  test('giả mạo studentId qua query string vẫn nhận progress của chính mình', async ({ request }) => {
    const setup = await postProgress(request, ctx, ctx.studentA.token, 552);
    expect(setup.status(), 'setup POST của A phải 200').toBe(200);
    const spoof = `?studentId=${ctx.studentA.user.id}&userId=${ctx.studentA.user.id}`;
    expect(await lessonProgress(request, ctx, ctx.studentB.token, spoof)).toBeNull();
  });
});

test.describe('Course Detail — người không phải student đã enroll không nhận progress cá nhân', () => {
  let ctx;
  test.beforeEach(async ({ request }) => {
    ctx = await seedContext(request);
    const setup = await postProgress(request, ctx, ctx.studentA.token, 552);
    expect(setup.status(), 'setup POST của student A phải 200').toBe(200);
    expect(await getProgressRows(ctx.studentA.user.id, ctx.lessonId), 'student A phải có 1 row').toHaveLength(1);
  });

  // Đã xác nhận với Quân: progress là null (không chấp nhận thiếu field hay object)
  test('student chưa enroll => progress null', async ({ request }) => {
    await expectNoProgress(request, ctx, ctx.outsider.token);
  });

  test('khách (không token) => progress null', async ({ request }) => {
    await expectNoProgress(request, ctx, null);
  });

  test('instructor owner => progress null', async ({ request }) => {
    await expectNoProgress(request, ctx, ctx.instructor.token);
  });

  test('admin => progress null', async ({ request }) => {
    await expectNoProgress(request, ctx, ctx.admin.token);
  });
});

test.describe('Course Detail — token không hợp lệ', () => {
  let ctx;
  test.beforeEach(async ({ request }) => {
    ctx = await seedContext(request);
  });

  // Đã xác nhận với Quân: token sai/hết hạn => 401 (không coi như khách)
  test('token sai trên Course Detail => 401', async ({ request }) => {
    const res = await getDetail(request, ctx, 'invalid.token.value');
    expect(res.status()).toBe(401);
  });
});

test.describe('Course Detail — lesson quiz và pending', () => {
  let ctx;
  let quizLessonId;
  test.beforeEach(async ({ request }) => {
    ctx = await seedContext(request);
    const db = await getDbClient();
    try {
      const mod = await db.query('SELECT id FROM modules WHERE course_id = $1 LIMIT 1', [ctx.courseId]);
      const q = await db.query(
        `INSERT INTO lessons (module_id, title, type, order_index)
         VALUES ($1, 'Quiz 1', 'quiz', 1) RETURNING id`,
        [mod.rows[0].id],
      );
      quizLessonId = q.rows[0].id;
    } finally {
      await db.end?.();
    }
  });

  test('lesson quiz chưa có tiến độ → progress=null', async ({ request }) => {
    const res = await getDetail(request, ctx, ctx.studentA.token);
    expect(res.status()).toBe(200);
    const lesson = findById(await res.json(), quizLessonId);
    expect(lesson, 'lesson quiz phải có trong outline').toBeTruthy();
    expect(lesson.progress).toBeNull();
  });

  test.skip('enrollment dropped => không có progress — TODO seed đổi status enrollment qua DB (cần tên bảng/cột từ Tú)', async () => {});
  test.skip('video processing/failed vẫn giữ progress đã lưu nhưng ẩn URL — TODO seed asset 3 trạng thái (#99)', async () => {});
  test.skip('course draft: student không thấy, owner/admin thấy — TODO seed course draft', async () => {});
});