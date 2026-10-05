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
// Đã đối chiếu với course.routes.js + openapi-spec.yaml thật:
// - GET /api/v1/courses trả về object phân trang: { items: [...], page, limit, total }
// - status dùng course_status ENUM('draft','published') — chữ THƯỜNG.
// - Response dùng camelCase.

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

  test(
    'TC-COURSE-01: course PUBLISHED xuất hiện trong catalog công khai → 200',
    async ({ request }) => {
      await insertCourse(db, {
        instructorId: instructor.id,
        title: 'Course công khai',
        status: 'published',
      });

      const res = await request.get(COURSES_API);
      expect(res.status()).toBe(200);

      const body = await res.json();
      expect(Array.isArray(body.items)).toBe(true);
      expect(body.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ title: 'Course công khai', status: 'published' }),
        ])
      );
    }
  );

  test(
    'TC-COURSE-02: course DRAFT KHÔNG xuất hiện trong catalog công khai → 200, list không chứa DRAFT',
    async ({ request }) => {
      await insertCourse(db, {
        instructorId: instructor.id,
        title: 'Course nháp',
        status: 'draft',
      });

      const res = await request.get(COURSES_API);
      expect(res.status()).toBe(200);

      const body = await res.json();
      expect(Array.isArray(body.items)).toBe(true);
      expect(body.items.some((c) => c.status === 'draft')).toBe(false);
      expect(body.items.some((c) => c.title === 'Course nháp')).toBe(false);
    }
  );

});