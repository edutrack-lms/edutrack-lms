import pg from 'pg';

const { Client } = pg;

export async function getDbClient() {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL chưa được set. Chạy test với: DATABASE_URL=postgres://... node --test tests/'
    );
  }
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  return client;
}

export async function resetUsersTable(client) {
  await client.query('DELETE FROM users'); // ADAPT: tên bảng nếu khác
}

export async function insertUser(client, { name, email, passwordHash, role = 'student', status = 'active' }) {
  const normalizedEmail = email.trim().toLowerCase();
  const { rows } = await client.query(
    `INSERT INTO users (name, email, password_hash, role, status)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, email, role, status`,
    [name, normalizedEmail, passwordHash, role, status]
  );
  return rows[0];
}

export async function setUserStatus(client, email, status) {
  const normalizedEmail = email.trim().toLowerCase();
  await client.query('UPDATE users SET status = $1 WHERE email = $2', [status, normalizedEmail]);
}

// ============================================================================
// BỔ SUNG Sprint 3 (QA-COURSE-01) — DRAFT, CHƯA đối chiếu migration thật.
// Tên bảng/cột suy ra từ SRS mục 8.1 (Course/Module/Lesson/Enrollment) và
// migrations/001_init_schema.sql (15 bảng gốc, theo mô tả trong handoff —
// chưa tự xem file thật). Khi Tú merge DB-COURSE-01, ĐỐI CHIẾU LẠI toàn bộ
// tên bảng/cột dưới đây trước khi dùng, không tin theo mặc định.
// ============================================================================

export async function resetCourseTables(client) {
  // ADAPT: thứ tự xoá giả định theo FK: enrollment -> lesson -> module ->
  // course, để không vi phạm ràng buộc khóa ngoại. Xác nhận lại thứ tự thật
  // theo migrations/001_init_schema.sql + DB-COURSE-01.
  await client.query('DELETE FROM enrollments');   // ADAPT: tên bảng nếu khác
  await client.query('DELETE FROM lessons');        // ADAPT: tên bảng nếu khác
  await client.query('DELETE FROM modules');        // ADAPT: tên bảng nếu khác
  await client.query('DELETE FROM courses');        // ADAPT: tên bảng nếu khác
}

export async function insertCourse(
  client,
  { instructorId, title, description = '', category = 'general', status = 'DRAFT' }
) {
  // ADAPT: tên cột/bảng + tên value enum status ('DRAFT'/'PUBLISHED' theo
  // SRS mục 8.1 — CHƯA xác nhận migration dùng chữ hoa hay chữ thường,
  // khác với users.role/status vốn đã xác nhận là chữ thường).
  const { rows } = await client.query(
    `INSERT INTO courses (instructor_id, title, description, category, status)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, instructor_id, title, description, category, status`,
    [instructorId, title, description, category, status]
  );
  return rows[0];
}

export async function insertModule(client, { courseId, title, orderIndex = 0 }) {
  // ADAPT: tên cột/bảng thật
  const { rows } = await client.query(
    `INSERT INTO modules (course_id, title, order_index)
     VALUES ($1, $2, $3)
     RETURNING id, course_id, title, order_index`,
    [courseId, title, orderIndex]
  );
  return rows[0];
}

export async function insertLesson(
  client,
  { moduleId, title, type = 'video', orderIndex = 0, required = true }
) {
  // ADAPT: tên cột/bảng thật; type enum ('video'/'quiz' theo SRS mục 8.1)
  const { rows } = await client.query(
    `INSERT INTO lessons (module_id, title, type, order_index, required)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, module_id, title, type, order_index, required`,
    [moduleId, title, type, orderIndex, required]
  );
  return rows[0];
}

export async function insertEnrollment(client, { studentId, courseId, status = 'active' }) {
  // ADAPT: tên cột/bảng thật; UNIQUE(student_id, course_id) nên tồn tại ở DB
  // theo BR chống duplicate enrollment — nếu có, insert trùng sẽ tự lỗi.
  const { rows } = await client.query(
    `INSERT INTO enrollments (student_id, course_id, status)
     VALUES ($1, $2, $3)
     RETURNING id, student_id, course_id, status`,
    [studentId, courseId, status]
  );
  return rows[0];
}