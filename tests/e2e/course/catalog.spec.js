import { test, expect } from '@playwright/test';
import bcrypt from 'bcryptjs';
import {
  getDbClient,
  resetUsersTable,
  insertUser,
  resetCourseTables,
  insertCourse,
} from '../helpers/db.js';

// QA-COURSE-01 — Sprint 3 (EduTrack LMS)
// Phạm vi: Course Catalog (public) — BR-01, FR-08
//
// ⚠️ Vẫn test.skip() — Course API (BE-COURSE-01, Quân) CHƯA có bằng chứng
// merge trên nhánh tích hợp. Migration (DB-COURSE-01, Tú) thì KHÔNG cần
// mới — đã CONFIRMED courses/modules/lessons/enrollments tồn tại sẵn từ
// Sprint 1 (migrations/001_init_schema.sql dòng 42-143, đã đọc file thật).
// status dùng course_status ENUM('draft','published') — chữ THƯỜNG.
// Bỏ .skip khi BE-COURSE-01 merge.

const COURSES_API = '/api/v1/courses';
const PASSWORD = 'password123';

let db;
let passwordHash;
let instructor;

test.beforeAll(async () => {
  db = await getDbClient();
  passwordHash = await bcrypt.hash(PASSWORD, 12);
});

test.afterAll(async () => {
  await db?.end();
});

test.beforeEach(async () => {
  await resetCourseTables(db);
  await resetUsersTable(db);
  instructor = await insertUser(db, {
    name: 'Instructor seed',
    email: `instructor-${Date.now()}@example.com`,
    passwordHash,
    role: 'instructor',
  });
});

test.describe('Course Catalog (public) — BR-01, FR-08', () => {

  test.skip(
    'TC-COURSE-01: course PUBLISHED xuất hiện trong catalog công khai → 200 [PENDING - phụ thuộc BE-COURSE-01]',
    async ({ request }) => {
      await insertCourse(db, {
        instructorId: instructor.id,
        title: 'Course công khai',
        status: 'published',
      });

      const res = await request.get(COURSES_API);
      expect(res.status()).toBe(200);

      const body = await res.json();
      const items = Array.isArray(body) ? body : body.items; // TODO: chốt shape thật
      expect(items).toEqual(
        expect.arrayContaining([expect.objectContaining({ status: 'published' })])
      );
    }
  );

  test.skip(
    'TC-COURSE-02: course DRAFT KHÔNG xuất hiện trong catalog công khai → 200, list không chứa DRAFT [PENDING - phụ thuộc BE-COURSE-01]',
    async ({ request }) => {
      await insertCourse(db, {
        instructorId: instructor.id,
        title: 'Course nháp',
        status: 'draft',
      });

      const res = await request.get(COURSES_API);
      expect(res.status()).toBe(200);

      const body = await res.json();
      const items = Array.isArray(body) ? body : body.items; // TODO: chốt shape thật
      expect(items.some((c) => c.status === 'draft')).toBe(false);
    }
  );

});