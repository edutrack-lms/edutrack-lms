// tests/e2e/videos/video-asset.api.spec.js
// QA-VIDEO-01 / issue #33: API test cho lesson + VideoAsset (BE-VIDEO-01, #90).
// Nguồn contract: backend/VIDEO_ASSET.md + mục "QA handoff" trong cùng file.
//
// GIẢ ĐỊNH CẦN XÁC NHẬN TRƯỚC KHI CHẠY (đánh dấu ASSUMPTION):
//  A1. helpers/db.js: getDbClient() trả client đã connect; insertUser(db, {role,email,password}) và
//      insertCourse(db, {instructorId,status}) trả object có .id. Nếu chữ ký khác, sửa 2 hàm seed().
//  A2. Login: POST /api/v1/auth/login {email,password} -> { accessToken }.
//  A3. Bảng modules(course_id, title, order_index) và video_assets(id, lesson_id, storage_url, duration, status).
//  A4. Response lesson: body.lesson ?? body.  Nếu khác, sửa lessonOf().
//  A5. Module tạo qua API: POST /api/v1/courses/:courseId/modules {title, orderIndex} (giống progress spec).
//  A6. Mã lỗi: 401 anonymous, 403 sai role/không phải owner, 400 validation, 404 không tìm thấy.
//
// Test DB guard: getDbClient() yêu cầu URL chứa "test". KHÔNG bỏ guard. KHÔNG chạy trên production.

import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { getDbClient, insertUser, insertCourse } from '../helpers/db.js'; // helpers nằm ở tests/e2e/helpers/

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PASSWORD = 'password123';
const VALID_URL = 'https://cdn.example.test/videos/demo.mp4';
const INT_MAX = 2147483647;
const uniq = () => Math.random().toString(36).slice(2, 8);

let db;
let passwordHash;
test.beforeAll(async () => {
  db = await getDbClient();
  passwordHash = await bcrypt.hash(PASSWORD, 12);
});
test.afterAll(async () => { if (db) await db.end(); });

// ---------- helpers ----------

async function seed(request) {
  const tag = uniq();
  const emails = {
    owner: `va-owner-${tag}@example.com`,
    other: `va-other-${tag}@example.com`,
    student: `va-student-${tag}@example.com`,
    admin: `va-admin-${tag}@example.com`,
  };
  const owner = await insertUser(db, { name: 'va owner', email: emails.owner, passwordHash, role: 'instructor' });
  await insertUser(db, { name: 'va other', email: emails.other, passwordHash, role: 'instructor' });
  await insertUser(db, { name: 'va student', email: emails.student, passwordHash, role: 'student' });
  await insertUser(db, { name: 'va admin', email: emails.admin, passwordHash, role: 'admin' });
  const course = await insertCourse(db, { instructorId: owner.id, title: `VA course ${tag}`, status: 'published' });

  const ownerToken = await login(request, emails.owner);
  const m = await request.post(`/api/v1/courses/${course.id}/modules`, {
    headers: auth(ownerToken),
    data: { title: 'M1', orderIndex: 0 }, // orderIndex bắt buộc (theo progress spec)
  });
  expect(m.status(), 'setup: tạo module').toBeLessThan(300);
  const moduleId = (await m.json()).id;
  return { emails, course, moduleId };
}

async function login(request, email) {
  const res = await request.post('/api/v1/auth/login', { data: { email, password: PASSWORD } }); // A2
  expect(res.status(), `login setup ${email}`).toBe(200);
  return (await res.json()).accessToken;
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const lessonOf = (body) => body.lesson ?? body; // A4

let lessonSeq = 0;
async function createLesson(request, token, moduleId, data) {
  // orderIndex bắt buộc giống module (ASSUMPTION: lesson dùng cùng quy ước)
  return request.post(`/api/v1/courses/modules/${moduleId}/lessons`, {
    headers: auth(token),
    data: { orderIndex: ++lessonSeq, ...data },
  });
}

async function patchLesson(request, token, lessonId, data) {
  return request.patch(`/api/v1/courses/lessons/${lessonId}`, { headers: auth(token), data });
}

async function assetRows(lessonId) {
  const { rows } = await db.query(
    'SELECT id, storage_url, duration, status FROM video_assets WHERE lesson_id = $1', [lessonId] // A3
  );
  return rows;
}

async function lessonRow(lessonId) {
  const { rows } = await db.query('SELECT id, title, type, content_url FROM lessons WHERE id = $1', [lessonId]);
  return rows[0];
}

async function lessonCount(moduleId) {
  const { rows } = await db.query('SELECT count(*)::int AS n FROM lessons WHERE module_id = $1', [moduleId]);
  return rows[0].n;
}

async function setAssetStatus(lessonId, status) {
  await db.query('UPDATE video_assets SET status = $2 WHERE lesson_id = $1', [lessonId, status]);
}

// Tạo lesson video có asset bằng owner, trả về lessonId và token của owner.
async function ownerLesson(request, s, asset = { storageUrl: VALID_URL, duration: 120 }) {
  const token = await login(request, s.emails.owner);
  const res = await createLesson(request, token, s.moduleId, { title: 'L1', type: 'video', videoAsset: asset });
  if (res.status() !== 201) {
    throw new Error(`setup: tạo lesson lỗi ${res.status()}: ${await res.text()}`);
  }
  return { token, lessonId: lessonOf(await res.json()).id };
}

// ---------- tests ----------

test('VA-01 owner tạo lesson video kèm videoAsset: status processing, response không lộ asset', async ({ request }) => {
  const s = await seed(request);
  const token = await login(request, s.emails.owner);
  const res = await createLesson(request, token, s.moduleId, {
    title: 'L1', type: 'video', videoAsset: { storageUrl: VALID_URL, duration: 120 },
  });
  expect(res.status()).toBe(201);
  const lesson = lessonOf(await res.json());
  expect(lesson.videoAsset).toBeNull();      // chưa ready -> không trả asset
  expect(lesson.videoStatus).toBe('processing');
  expect(lesson.progress).toBeNull();
  expect(await assetRows(lesson.id)).toEqual([
    expect.objectContaining({ storage_url: VALID_URL, duration: 120, status: 'processing' }),
  ]);
});

test('VA-02 admin được ghi videoAsset trên khóa của instructor khác', async ({ request }) => {
  const s = await seed(request);
  const { lessonId } = await ownerLesson(request, s);
  const adminToken = await login(request, s.emails.admin);
  const res = await patchLesson(request, adminToken, lessonId, {
    videoAsset: { storageUrl: VALID_URL, duration: 200 },
  });
  expect(res.status()).toBe(200);
  expect(await assetRows(lessonId)).toEqual([expect.objectContaining({ duration: 200 })]);
});

test('VA-03 student, instructor không sở hữu và anonymous không ghi được lesson/asset', async ({ request }) => {
  const s = await seed(request);
  const { lessonId } = await ownerLesson(request, s);
  const before = await lessonCount(s.moduleId);
  const studentToken = await login(request, s.emails.student);
  const otherToken = await login(request, s.emails.other);

  const body = { title: 'X', type: 'video', videoAsset: { storageUrl: VALID_URL, duration: 10 } };
  expect((await createLesson(request, studentToken, s.moduleId, body)).status()).toBe(403);
  expect((await createLesson(request, otherToken, s.moduleId, body)).status()).toBe(403);
  expect((await createLesson(request, null, s.moduleId, body)).status()).toBe(401);

  expect((await patchLesson(request, studentToken, lessonId, { videoAsset: { storageUrl: VALID_URL, duration: 10 } })).status()).toBe(403);
  expect((await patchLesson(request, otherToken, lessonId, { videoAsset: { storageUrl: VALID_URL, duration: 10 } })).status()).toBe(403);

  expect(await lessonCount(s.moduleId)).toBe(before);
  expect(await assetRows(lessonId)).toEqual([expect.objectContaining({ duration: 120 })]);
});

test('VA-04 PATCH chỉ có videoAsset (không có type/title) giữ nguyên type và title', async ({ request }) => {
  const s = await seed(request);
  const { token, lessonId } = await ownerLesson(request, s);
  const res = await patchLesson(request, token, lessonId, { videoAsset: { storageUrl: VALID_URL, duration: 300 } });
  expect(res.status()).toBe(200);
  expect(await lessonRow(lessonId)).toMatchObject({ title: 'L1', type: 'video' });
  expect(await assetRows(lessonId)).toEqual([expect.objectContaining({ duration: 300 })]);
});

test('VA-05 videoAsset không hợp lệ với quiz: POST và PATCH đều 400, không ghi row', async ({ request }) => {
  const s = await seed(request);
  const token = await login(request, s.emails.owner);
  const asset = { storageUrl: VALID_URL, duration: 60 };

  const created = await createLesson(request, token, s.moduleId, { title: 'Q', type: 'quiz', videoAsset: asset });
  expect(created.status()).toBe(400);

  const { lessonId } = await ownerLesson(request, s);
  const quizPatch = await patchLesson(request, token, lessonId, { type: 'quiz', videoAsset: asset });
  expect(quizPatch.status()).toBe(400);
  expect(await lessonRow(lessonId)).toMatchObject({ type: 'video' });
});

test('VA-06 videoAsset rỗng, thiếu field hoặc thừa field: 400', async ({ request }) => {
  const s = await seed(request);
  const token = await login(request, s.emails.owner);
  const before = await lessonCount(s.moduleId);
  // Đối chứng: request hợp lệ PHẢI 201, nếu không thì các case 400 bên dưới không có ý nghĩa
  const control = await createLesson(request, token, s.moduleId, { title: 'OK', type: 'video', videoAsset: { storageUrl: VALID_URL, duration: 60 } });
  expect(control.status(), 'đối chứng: request hợp lệ phải 201').toBe(201);
  const bad = [
    {},                                                    // rỗng
    { storageUrl: VALID_URL },                             // thiếu duration
    { duration: 60 },                                      // thiếu storageUrl
    { storageUrl: VALID_URL, duration: 60, note: 'x' },    // thừa field
  ];
  for (const videoAsset of bad) {
    const res = await createLesson(request, token, s.moduleId, { title: 'B', type: 'video', videoAsset });
    expect(res.status(), JSON.stringify(videoAsset)).toBe(400);
  }
  expect(await lessonCount(s.moduleId)).toBe(before + 1); // chỉ có lesson đối chứng
});

test('VA-07 URL: chỉ http(s), không credentials, tối đa 500 ký tự', async ({ request }) => {
  const s = await seed(request);
  const token = await login(request, s.emails.owner);
  const rejected = [
    'ftp://cdn.example.test/a.mp4',
    'javascript:alert(1)',
    'https://user:pass@cdn.example.test/a.mp4',
    'https://cdn.example.test/' + 'a'.repeat(501),        // > 500
    'not a url',
  ];
  for (const storageUrl of rejected) {
    const res = await createLesson(request, token, s.moduleId, { title: 'U', type: 'video', videoAsset: { storageUrl, duration: 60 } });
    expect(res.status(), storageUrl.slice(0, 40)).toBe(400);
  }
  // Đúng 500 ký tự phải được chấp nhận (15 + 485 = 500)
  const exact = 'https://cdn.example.test/' + 'a'.repeat(500 - 'https://cdn.example.test/'.length);
  expect(exact.length).toBe(500);
  const ok = await createLesson(request, token, s.moduleId, { title: 'U500', type: 'video', videoAsset: { storageUrl: exact, duration: 60 } });
  expect(ok.status()).toBe(201);
});

test('VA-08 duration: số nguyên dương, tối đa PostgreSQL INTEGER', async ({ request }) => {
  const s = await seed(request);
  const token = await login(request, s.emails.owner);
  for (const duration of [0, -1, 1.5, INT_MAX + 1]) {
    const res = await createLesson(request, token, s.moduleId, { title: 'D', type: 'video', videoAsset: { storageUrl: VALID_URL, duration } });
    expect(res.status(), `duration=${duration}`).toBe(400);
  }
  for (const duration of [1, INT_MAX]) {
    const res = await createLesson(request, token, s.moduleId, { title: 'D', type: 'video', videoAsset: { storageUrl: VALID_URL, duration } });
    expect(res.status(), `duration=${duration}`).toBe(201);
  }
});

test('VA-09 chống status injection: client gửi status=ready bị từ chối, DB vẫn processing', async ({ request }) => {
  const s = await seed(request);
  const token = await login(request, s.emails.owner);
  const before = await lessonCount(s.moduleId);
  const control = await createLesson(request, token, s.moduleId, { title: 'OK', type: 'video', videoAsset: { storageUrl: VALID_URL, duration: 60 } });
  expect(control.status(), 'đối chứng: request hợp lệ phải 201').toBe(201);

  const res = await createLesson(request, token, s.moduleId, {
    title: 'I', type: 'video', videoAsset: { storageUrl: VALID_URL, duration: 60, status: 'ready' },
  });
  expect(res.status()).toBe(400);
  expect(await lessonCount(s.moduleId)).toBe(before + 1); // request bị từ chối, không tạo thêm lesson
});

test('VA-10 một asset duy nhất cho mỗi lesson: PATCH upsert giữ nguyên asset id', async ({ request }) => {
  const s = await seed(request);
  const { token, lessonId } = await ownerLesson(request, s);
  const [first] = await assetRows(lessonId);

  const res = await patchLesson(request, token, lessonId, { videoAsset: { storageUrl: 'https://cdn.example.test/v2.mp4', duration: 90 } });
  expect(res.status()).toBe(200);

  const rows = await assetRows(lessonId);
  expect(rows).toHaveLength(1);
  expect(rows[0].id).toBe(first.id);
  expect(rows[0]).toMatchObject({ storage_url: 'https://cdn.example.test/v2.mp4', duration: 90, status: 'processing' });
});

test('VA-11 resubmit metadata giống hệt khi đang ready: giữ ready; đổi duration: reset processing', async ({ request }) => {
  const s = await seed(request);
  const { token, lessonId } = await ownerLesson(request, s);
  await setAssetStatus(lessonId, 'ready');

  let res = await patchLesson(request, token, lessonId, { videoAsset: { storageUrl: VALID_URL, duration: 120 } });
  expect(res.status()).toBe(200);
  expect((await assetRows(lessonId))[0].status).toBe('ready');

  res = await patchLesson(request, token, lessonId, { videoAsset: { storageUrl: VALID_URL, duration: 121 } });
  expect(res.status()).toBe(200);
  expect((await assetRows(lessonId))[0]).toMatchObject({ duration: 121, status: 'processing' });
});

test('VA-12 resubmit asset đang failed: restart về processing', async ({ request }) => {
  const s = await seed(request);
  const { token, lessonId } = await ownerLesson(request, s);
  await setAssetStatus(lessonId, 'failed');

  const res = await patchLesson(request, token, lessonId, { videoAsset: { storageUrl: VALID_URL, duration: 120 } });
  expect(res.status()).toBe(200);
  expect((await assetRows(lessonId))[0].status).toBe('processing');
});

test('VA-13 PATCH không có videoAsset giữ nguyên asset đã lưu (id, url, duration, status)', async ({ request }) => {
  const s = await seed(request);
  const { token, lessonId } = await ownerLesson(request, s);
  await setAssetStatus(lessonId, 'ready');
  const [before] = await assetRows(lessonId);

  const res = await patchLesson(request, token, lessonId, { title: 'Đổi tên' });
  expect(res.status()).toBe(200);
  expect(await lessonRow(lessonId)).toMatchObject({ title: 'Đổi tên' });
  expect((await assetRows(lessonId))[0]).toEqual(before);
});

test('VA-14 chuyển sang quiz: response ẩn asset, row vẫn còn; legacy contentUrl bị từ chối', async ({ request }) => {
  const s = await seed(request);
  const { token, lessonId } = await ownerLesson(request, s);
  await setAssetStatus(lessonId, 'ready');

  const res = await patchLesson(request, token, lessonId, { type: 'quiz' });
  expect(res.status()).toBe(200);
  const lesson = lessonOf(await res.json());
  expect(lesson.videoAsset).toBeNull();
  expect(lesson.videoStatus).toBeNull();
  expect(await assetRows(lessonId)).toHaveLength(1); // không xóa lịch sử

  // Lesson video mới: contentUrl legacy phải bị từ chối, dùng videoAsset.storageUrl
  const legacy = await createLesson(request, token, s.moduleId, { title: 'Legacy', type: 'video', contentUrl: VALID_URL });
  expect(legacy.status()).toBe(400);
});

test('VA-15 lỗi giữa chừng: PATCH có title hợp lệ + videoAsset sai thì không đổi gì (atomic)', async ({ request }) => {
  const s = await seed(request);
  const { token, lessonId } = await ownerLesson(request, s);
  const [before] = await assetRows(lessonId);

  const res = await patchLesson(request, token, lessonId, {
    title: 'Sẽ không được lưu', videoAsset: { storageUrl: 'ftp://bad.example.test/a.mp4', duration: 10 },
  });
  expect(res.status()).toBe(400);
  expect(await lessonRow(lessonId)).toMatchObject({ title: 'L1' });
  expect((await assetRows(lessonId))[0]).toEqual(before);
});

// Bổ sung từ QA handoff (ngoài 15 case): stale review token bị từ chối.
// Chạy CLI operator trên DB test (DATABASE_URL phải là DB test, có "test" trong URL).
test('VA-16 review operator: token cũ (xmin đã đổi) bị từ chối, asset vẫn processing', async ({ request }) => {
  const s = await seed(request);
  const { lessonId } = await ownerLesson(request, s);
  const backend = path.resolve(__dirname, '../../../backend');
  const env = { ...process.env };

  const out = execFileSync(process.execPath, ['scripts/review-video-asset.js', lessonId], { cwd: backend, env, encoding: 'utf8' });
  const m = /review_version\D+([A-Za-z0-9_-]+)/.exec(out); // ASSUMPTION: định dạng output CLI
  expect(m, 'không đọc được review_version từ output CLI').not.toBeNull();
  const token = m[1];

  // Đổi xmin của row bằng một UPDATE không đổi giá trị
  await db.query('UPDATE video_assets SET duration = duration WHERE lesson_id = $1', [lessonId]);

  expect(() => execFileSync(
    process.execPath,
    ['scripts/review-video-asset.js', lessonId, token, 'ready', '--confirm-media-reviewed'],
    { cwd: backend, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  )).toThrow();
  expect((await assetRows(lessonId))[0].status).toBe('processing');
});