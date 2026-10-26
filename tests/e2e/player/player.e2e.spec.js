  // tests/e2e/player/player.e2e.spec.js
  // QA-VIDEO-01 / issue #33: E2E player. Dữ liệu tạo qua DB helper, UI kiểm tra qua Playwright.
  import fs from 'fs';
  import { test, expect } from '@playwright/test';
  import bcrypt from 'bcryptjs';
  import { getDbClient, insertUser, insertCourse, insertModule, insertLesson, insertEnrollment } from '../helpers/db.js';

  const FE = process.env.FE_BASE_URL ?? 'http://localhost:5173';
  const API = process.env.API_BASE_URL ?? 'http://localhost:3000';
  const PASSWORD = 'password123';
  // Đường dẫn fixture trên máy: đặt trong biến môi trường, không ghi cứng.
  // Ví dụ (Windows): set VIDEO_FIXTURE_PATH=C:\Users\htai7\edutrack-fixtures\lesson-120s.mp4
  const VIDEO_FILE = process.env.VIDEO_FIXTURE_PATH;
  const VIDEO_URL = 'https://cdn.example.test/videos/lesson-120s.mp4';
  const uniq = () => Math.random().toString(36).slice(2, 8);

  let db;
  let passwordHash;

  async function waitForPlayerSettled(page, target, tol = 0.5) {
  await page.waitForFunction(
    ([t, tol]) => {
      const v = document.querySelector('video');
      return !!v && !v.seeking && v.readyState >= 2 && Math.abs(v.currentTime - t) <= tol;
    },
    [target, tol],
    { timeout: 15000 }
  );
}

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

  // Trả file mp4 thật thay cho storageUrl giả, có hỗ trợ HTTP Range (206) để tua được.
  async function serveVideo(page) {
    const body = fs.readFileSync(VIDEO_FILE);
    const size = body.length;

    await page.route(VIDEO_URL, (route) => {
      const range = route.request().headers()['range'];

      if (!range) {
        return route.fulfill({
          status: 200,
          headers: {
            'Accept-Ranges': 'bytes',
            'Content-Type': 'video/mp4',
            'Content-Length': String(size),
          },
          body,
        });
      }

      const m = /bytes=(\d*)-(\d*)/.exec(range);
      let start;
      let end;
      if (m && m[1] === '' && m[2] !== '') {
        // Dạng "bytes=-N": N byte cuối
        start = Math.max(size - parseInt(m[2], 10), 0);
        end = size - 1;
      } else {
        start = m && m[1] !== '' ? parseInt(m[1], 10) : 0;
        end = m && m[2] !== '' ? parseInt(m[2], 10) : size - 1;
      }
      end = Math.min(end, size - 1);

      if (start >= size || start > end) {
        return route.fulfill({ status: 416, headers: { 'Content-Range': `bytes */${size}` } });
      }

      return route.fulfill({
        status: 206,
        headers: {
          'Accept-Ranges': 'bytes',
          'Content-Type': 'video/mp4',
          'Content-Range': `bytes ${start}-${end}/${size}`,
          'Content-Length': String(end - start + 1),
        },
        body: body.subarray(start, end + 1),
      });
    });
  }

  test('resume: mở lại đúng vị trí đã lưu', async ({ page }) => {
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

  test('PLAYER-PROG-02: lưu tiến độ thành công (200), DB và response khớp nhau', async ({ page }) => {
    const { course, lesson, student, email } = await seedPlayable({ status: 'ready' });
    await serveVideo(page);
    await loginUI(page, email);
    await page.goto(`${FE}/courses/${course.id}`);
    await page.getByText('L1', { exact: true }).click();
    const video = page.locator('video');
    await expect(video).toBeVisible();

    const saveRes = page.waitForResponse(
      (r) => r.url().includes('/progress') && r.request().method() === 'POST',
      { timeout: 25_000 }
    );
    await video.evaluate((v) => v.play().catch(() => {}));
    const res = await saveRes;
    expect(res.status()).toBe(200);

    const sent = res.request().postDataJSON();
    const { rows } = await db.query(
      'SELECT percent, completed, last_position FROM lesson_progress WHERE student_id = $1 AND lesson_id = $2',
      [student.id, lesson.id]
    );
    expect(rows.length).toBe(1);
    expect(Number(rows[0].last_position)).toBe(sent.watchedSeconds);
    expect(rows[0].completed).toBe(false);
  });
  test('PLAYER-RETRY-01: lỗi mạng khi lưu progress → gửi lại sau khoảng 5 giây và lưu vào DB', async ({ page }) => {
    const { course, lesson, student, email } = await seedPlayable({ status: 'ready' });
    await serveVideo(page);
    await loginUI(page, email);
    await page.goto(`${FE}/courses/${course.id}`);
    await page.getByText('L1', { exact: true }).click();
    const video = page.locator('video');
    await expect(video).toBeVisible();

    const posts = [];
    await page.route(/\/progress$/, async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      posts.push({ t: Date.now(), body: route.request().postDataJSON() });
      if (posts.length === 1) return route.abort('failed');
      return route.continue();
    });

    await video.evaluate((v) => v.play().catch(() => {}));
    await expect.poll(() => posts.length, { timeout: 25_000 }).toBeGreaterThanOrEqual(2);
    const gap = posts[1].t - posts[0].t;
    expect(gap).toBeGreaterThanOrEqual(4500);
    expect(gap).toBeLessThanOrEqual(6000);

    await expect.poll(async () => {
      const { rows } = await db.query(
        'SELECT last_position FROM lesson_progress WHERE student_id = $1 AND lesson_id = $2',
        [student.id, lesson.id]
      );
      return rows.length ? Number(rows[0].last_position) : null;
    }, { timeout: 15_000 }).toBe(posts[1].body.watchedSeconds);
  });

  test('PLAYER-PAUSE-01: bấm tạm dừng → lưu ngay đúng vị trí lúc dừng và ghi vào DB', async ({ page }) => {
    const { course, lesson, student, email } = await seedPlayable({ status: 'ready' });
    await serveVideo(page);
    await loginUI(page, email);
    await page.goto(`${FE}/courses/${course.id}`);
    await page.getByText('L1', { exact: true }).click();
    const video = page.locator('video');
    await expect(video).toBeVisible();

    await video.evaluate((v) => v.play().catch(() => {}));
    await page.waitForTimeout(3000);

    const posts = [];
    page.on('request', (r) => {
      if (r.url().includes('/progress') && r.method() === 'POST') {
        posts.push({ t: Date.now(), body: r.postDataJSON() });
      }
    });
    const pausedAt = await video.evaluate((v) => {
      v.pause();
      return v.currentTime;
    });
    const pauseT = Date.now();

    await expect.poll(() => posts.length, { timeout: 2000 }).toBeGreaterThanOrEqual(1);
    expect(posts[0].t - pauseT).toBeLessThan(2000);
    expect(posts[0].body.watchedSeconds).toBe(Math.floor(pausedAt));

    await expect.poll(async () => {
      const { rows } = await db.query(
        'SELECT last_position FROM lesson_progress WHERE student_id = $1 AND lesson_id = $2',
        [student.id, lesson.id]
      );
      return rows.length ? Number(rows[0].last_position) : null;
    }, { timeout: 15_000 }).toBe(posts[0].body.watchedSeconds);
  });
  test('PLAYER-RESUME-02: sau khi người dùng tua tay, canplay không kéo video về lastPosition', async ({ page }) => {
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

    // Người dùng tua tay về 30 giây, rồi trình duyệt phát canplay
    await video.evaluate((v) => {
      v.currentTime = 30;
      v.dispatchEvent(new Event('canplay'));
    });
    await page.waitForTimeout(1500);
    const t = await video.evaluate((v) => v.currentTime);
    expect(Math.abs(t - 30)).toBeLessThanOrEqual(1);
  });
  // TODO: E2E-09 (không gửi khi pause) và E2E-08 chi tiết hơn sau khi các test trên pass.
  test('PLAYER-COMP-90-01: reaching 90 percent marks the lesson completed in DB', async ({ page }) => {
    const { course, lesson, student, email } = await seedPlayable({ status: 'ready' });
    await serveVideo(page);
    await loginUI(page, email);
    await page.goto(`${FE}/courses/${course.id}`);
    await page.getByText('L1', { exact: true }).click();
    const video = page.locator('video');
    await expect(video).toBeVisible();

    // Seek to 92% of the real media duration, then let the player report progress.
    await video.evaluate(async (v) => {
      await new Promise((res) => (v.readyState >= 1 ? res() : v.addEventListener('loadedmetadata', res, { once: true })));
      v.currentTime = v.duration * 0.92;
      await v.play().catch(() => {});
    });
    await page.waitForTimeout(3000);
    await video.evaluate((v) => v.pause());

    await expect.poll(async () => {
      const { rows } = await db.query(
        'SELECT completed FROM lesson_progress WHERE student_id = $1 AND lesson_id = $2',
        [student.id, lesson.id]
      );
      return rows.length ? rows[0].completed : null;
    }, { timeout: 15_000 }).toBe(true);
  });
  test('PLAYER-COMP-90-02: 107 giây (dưới 90% của 120 giây) chưa hoàn thành', async ({ page }) => {
  const { course, lesson, student, email } = await seedPlayable({ status: 'ready' });
  await serveVideo(page);
  await loginUI(page, email);
  await page.goto(`${FE}/courses/${course.id}`);
  await page.getByText('L1', { exact: true }).click();
  const video = page.locator('video');
  await expect(video).toBeVisible();

  // Đăng ký trước khi play/pause, chỉ nhận đúng payload 107.
  const save107 = page.waitForResponse(
    (r) => r.url().includes('/progress') && r.request().method() === 'POST'
      && r.request().postDataJSON()?.watchedSeconds === 107,
    { timeout: 25_000 }
  );

  await video.evaluate(async (v) => {
    await new Promise((res) => (v.readyState >= 1 ? res() : v.addEventListener('loadedmetadata', res, { once: true })));
    v.currentTime = 107;
    await v.play().catch(() => {});
  });
  // Pause khi vị trí còn trong khoảng [107, 107.4) để payload đúng 107 dù làm tròn xuống hay làm tròn.
  await page.waitForFunction(() => {
    const v = document.querySelector('video');
    return !!v && v.currentTime >= 107 && v.currentTime < 107.4;
  }, null, { timeout: 5_000 });
  await video.evaluate((v) => v.pause());

  const res = await save107;
  expect(res.status()).toBe(200);
  expect(res.request().postDataJSON().watchedSeconds).toBe(107);
  const body = await res.json();
  expect(body.completed).toBe(false);

  await expect.poll(async () => {
    const { rows } = await db.query(
      'SELECT completed, last_position FROM lesson_progress WHERE student_id = $1 AND lesson_id = $2',
      [student.id, lesson.id]
    );
    return rows[0] ? { completed: rows[0].completed, last: Number(rows[0].last_position) } : null;
  }, { timeout: 15_000 }).toEqual({ completed: false, last: 107 });

  // Reload: vị trí khôi phục quanh 107, sai số ±1 giây hai phía.
  await page.reload();
  await page.getByText('L1', { exact: true }).click();
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate((v) => v.currentTime), { timeout: 15_000 })
    .toBeGreaterThanOrEqual(106);
  const restored = await video.evaluate((v) => v.currentTime);
  expect(restored).toBeLessThanOrEqual(108);
});
    test('PLAYER-COMP-90-03: 108 giây (đúng 90% của 120 giây) được đánh dấu hoàn thành', async ({ page }) => {
      const { course, lesson, student, email } = await seedPlayable({ status: 'ready' });
      await serveVideo(page);
      await loginUI(page, email);
      await page.goto(`${FE}/courses/${course.id}`);
      await page.getByText('L1', { exact: true }).click();
      const video = page.locator('video');
      await expect(video).toBeVisible();

      // Chặn các lần lưu tiến xa hơn 108 giây để DB chỉ phản ánh đúng mốc 108.
      await page.route(/\/progress$/, (route) => {
        const req = route.request();
        if (req.method() === 'POST' && (req.postDataJSON()?.watchedSeconds ?? 0) > 108) return route.abort();
        return route.continue();
      });

      // Chỉ nhận response của đúng request có watchedSeconds === 108.
      const save108 = page.waitForResponse(async (r) => {
        if (!(r.url().includes('/progress') && r.request().method() === 'POST')) return false;
        return r.request().postDataJSON()?.watchedSeconds === 108;
      }, { timeout: 25_000 });

      await video.evaluate(async (v) => {
        await new Promise((res) => (v.readyState >= 1 ? res() : v.addEventListener('loadedmetadata', res, { once: true })));
        v.currentTime = 108;
        await v.play().catch(() => {});
      });
      const res = await save108;
      await video.evaluate((v) => v.pause());

      expect(res.status()).toBe(200);
      expect((await res.json()).completed).toBe(true);

      await expect.poll(async () => {
        const { rows } = await db.query(
          'SELECT completed, last_position FROM lesson_progress WHERE student_id = $1 AND lesson_id = $2',
          [student.id, lesson.id]
        );
        return rows.length ? { completed: rows[0].completed, last_position: Number(rows[0].last_position) } : null;
      }, { timeout: 15_000 }).toEqual({ completed: true, last_position: 108 });
    });

    test('PLAYER-STICKY-01: completed stays true after saving a position below 90 percent', async ({ page }) => {
    const { course, lesson, student, email } = await seedPlayable({ status: 'ready' });
    await db.query(
      'INSERT INTO lesson_progress (student_id, lesson_id, percent, completed, last_position) VALUES ($1, $2, $3, $4, $5)',
      [student.id, lesson.id, 100, true, 110]
    );
    await serveVideo(page);
    await loginUI(page, email);
    await page.goto(`${FE}/courses/${course.id}`);
    await page.getByText('L1', { exact: true }).click();
    const video = page.locator('video');
    await expect(video).toBeVisible();

    // Chờ resume ban đầu về 110 ổn định trước khi tua tay.
    await waitForPlayerSettled(page, 110);

    // Bước 1: tua về 0, đăng ký trước đúng POST watchedSeconds=0, rồi chờ Player ổn định và response thành công.
    const zeroSaved = page.waitForResponse(
      (r) => r.url().includes('/progress') && r.request().method() === 'POST' && r.request().postDataJSON()?.watchedSeconds === 0,
      { timeout: 25_000 }
    );
    await video.evaluate((v) => { v.currentTime = 0; });
    await waitForPlayerSettled(page, 0);
    const zeroRes = await zeroSaved;
    expect(zeroRes.status()).toBe(200);

    // Bước 2: đăng ký trước POST có vị trí > 0, play đến khi có vị trí, rồi pause và chờ POST đó.
    const posSaved = page.waitForResponse(
      (r) => r.url().includes('/progress') && r.request().method() === 'POST' && (r.request().postDataJSON()?.watchedSeconds ?? 0) > 0,
      { timeout: 25_000 }
    );
    await video.evaluate((v) => v.play().catch(() => {}));
    await page.waitForFunction(() => document.querySelector('video').currentTime >= 2.5, null, { timeout: 10_000 });
    await video.evaluate((v) => v.pause());
    const posRes = await posSaved;
    expect(posRes.status()).toBe(200);
    const last = posRes.request().postDataJSON();
    expect(last.watchedSeconds).toBeGreaterThan(0);
    expect(last.watchedSeconds).toBeLessThan(108);

    // Bước 3: DB khớp vị trí mới, completed và percent giữ nguyên.
    await expect.poll(async () => {
      const { rows } = await db.query(
        'SELECT completed, percent, last_position FROM lesson_progress WHERE student_id = $1 AND lesson_id = $2',
        [student.id, lesson.id]
      );
      return rows.length
        ? { completed: rows[0].completed, percent: Number(rows[0].percent), last_position: Number(rows[0].last_position) }
        : null;
    }, { timeout: 15_000 }).toEqual({ completed: true, percent: 100, last_position: last.watchedSeconds });

    const token = await page.evaluate(() => JSON.parse(localStorage.getItem('auth-storage')).state.token);
    const detail = await page.request.get(`${API}/api/v1/courses/${course.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(detail.status()).toBe(200);
    const lessonJson = (await detail.json()).modules[0].lessons[0];
    expect(lessonJson.progress.completed).toBe(true);
    expect(Number(lessonJson.progress.percent)).toBe(100);
    expect(Number(lessonJson.progress.lastPosition)).toBe(last.watchedSeconds);

    // Reload: vị trí đã lưu được khôi phục (sai số 1 giây), trạng thái hoàn thành không đổi.
    await page.goto(`${FE}/courses/${course.id}`);
    await page.getByText('L1', { exact: true }).click();
    const reloaded = page.locator('video');
    await expect(reloaded).toBeVisible();
    await expect.poll(() => reloaded.evaluate((v) => v.currentTime), { timeout: 10_000 })
      .toBeGreaterThanOrEqual(last.watchedSeconds - 1);
    const after = await db.query(
      'SELECT completed, percent FROM lesson_progress WHERE student_id = $1 AND lesson_id = $2',
      [student.id, lesson.id]
    );
    expect(after.rows[0].completed).toBe(true);
    expect(Number(after.rows[0].percent)).toBe(100);
  });