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
// BỔ SUNG Sprint 3 (QA-COURSE-01) — CONFIRMED, đã đối chiếu trực tiếp
// migrations/001_init_schema.sql (dòng 17, 42-143) trên nhánh main thật.
// courses/modules/lessons/enrollments đã tồn tại từ Sprint 1, KHÔNG cần
// migration mới cho 4 bảng này. Ngoại lệ đã biết: bảng `courses` hiện
// KHÔNG có cột ảnh bìa dù FR-05 (SRS) yêu cầu — cần Quân/Linh xác nhận có
// bổ sung migration cho cột này hay defer sang sprint sau.
// ============================================================================

export async function resetCourseTables(client) {
  // Thứ tự xoá theo FK thật: courses.instructor_id là RESTRICT (không xoá
  // được course nếu còn ref), nhưng modules/lessons/enrollments đều CASCADE
  // từ courses — xoá courses cuối cùng vẫn an toàn, giữ thứ tự tường minh
  // enrollments -> lessons -> modules -> courses cho dễ đọc.
  await client.query('DELETE FROM enrollments');
  await client.query('DELETE FROM lessons');
  await client.query('DELETE FROM modules');
  await client.query('DELETE FROM courses');
}

export async function insertCourse(
  client,
  { instructorId, title, description = '', category = 'general', status = 'draft' }
) {
  // CONFIRMED theo migrations/001_init_schema.sql dòng 17, 42-50:
  // course_status ENUM('draft', 'published') — chữ THƯỜNG (khác giả định
  // 'DRAFT'/'PUBLISHED' trước đó, đã sửa). Cột: instructor_id, title,
  // description, category, status, created_at.
  const { rows } = await client.query(
    `INSERT INTO courses (instructor_id, title, description, category, status)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, instructor_id, title, description, category, status`,
    [instructorId, title, description, category, status]
  );
  return rows[0];
}

export async function insertModule(client, { courseId, title, orderIndex = 0 }) {
  // CONFIRMED theo migrations/001_init_schema.sql dòng 59-64.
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
  // CONFIRMED theo migrations/001_init_schema.sql dòng 71-78;
  // lesson_type ENUM('video', 'quiz') — chữ thường, khớp default bên dưới.
  const { rows } = await client.query(
    `INSERT INTO lessons (module_id, title, type, order_index, required)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, module_id, title, type, order_index, required`,
    [moduleId, title, type, orderIndex, required]
  );
  return rows[0];
}

export async function insertEnrollment(client, { studentId, courseId, status = 'active' }) {
  // CONFIRMED theo migrations/001_init_schema.sql dòng 132-140.
  // enrollment_status ENUM('active','completed','dropped'); có sẵn
  // CONSTRAINT uq_enrollment_student_course UNIQUE(student_id, course_id) —
  // insert trùng (student_id, course_id) sẽ tự ném lỗi unique violation.
  const { rows } = await client.query(
    `INSERT INTO enrollments (student_id, course_id, status)
     VALUES ($1, $2, $3)
     RETURNING id, student_id, course_id, status`,
    [studentId, courseId, status]
  );
  return rows[0];
}