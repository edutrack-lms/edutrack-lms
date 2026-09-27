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
// ⚠️ Vẫn test.skip() — Course API (BE-COURSE-01, Quân) và migration
// (DB-COURSE-01, Tú) chưa có bằng chứng merge trên nhánh tích hợp.
// Phần seed dữ liệu dùng helpers/db.js đã bổ sung Course — các hàm đó
// đang là DRAFT, tên cột/bảng SUY RA từ SRS mục 8.1, CHƯA đối chiếu
// migration thật (xem comment ADAPT trong helpers/db.js).
// Bỏ .skip + đối chiếu lại tên cột khi Tú/Quân merge xong.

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
        status: 'PUBLISHED',
      });

      const res = await request.get(COURSES_API);
      expect(res.status()).toBe(200);

      const body = await res.json();
      const items = Array.isArray(body) ? body : body.items; // TODO: chốt shape thật
      expect(items).toEqual(
        expect.arrayContaining([expect.objectContaining({ status: 'PUBLISHED' })])
      );
    }
  );

  test.skip(
    'TC-COURSE-02: course DRAFT KHÔNG xuất hiện trong catalog công khai → 200, list không chứa DRAFT [PENDING - phụ thuộc BE-COURSE-01]',
    async ({ request }) => {
      await insertCourse(db, {
        instructorId: instructor.id,
        title: 'Course nháp',
        status: 'DRAFT',
      });

      const res = await request.get(COURSES_API);
      expect(res.status()).toBe(200);

      const body = await res.json();
      const items = Array.isArray(body) ? body : body.items; // TODO: chốt shape thật
      expect(items.some((c) => c.status === 'DRAFT')).toBe(false);
    }
  );

});