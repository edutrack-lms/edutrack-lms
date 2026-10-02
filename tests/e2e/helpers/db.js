import pg from 'pg';

const { Client } = pg;

export async function getDbClient() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error(
      'DATABASE_URL chưa được set. Chạy test với: DATABASE_URL=postgres://... npx playwright test'
    );
  }
  if (!dbUrl.toLowerCase().includes('test')) {
    throw new Error(
      `Từ chối chạy E2E DB helper: DATABASE_URL phải trỏ tới database test (tên chứa "test"), hiện tại: ${dbUrl}`
    );
  }
  const client = new Client({ connectionString: dbUrl });
  await client.connect();
  return client;
}

export async function resetCourseTables(client) {
  // Thứ tự xoá theo FK thật: courses.instructor_id là RESTRICT,
  // giữ thứ tự tường minh enrollments -> lessons -> modules -> courses.
  await client.query('DELETE FROM enrollments');
  await client.query('DELETE FROM lessons');
  await client.query('DELETE FROM modules');
  await client.query('DELETE FROM courses');
}

export async function resetUsersTable(client) {
  // Xoá enrollments/courses trước vì courses.instructor_id là ON DELETE RESTRICT
  await resetCourseTables(client);
  await client.query('DELETE FROM users');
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
// BỔ SUNG Sprint 3 (QA-COURSE-01) — Đã đối chiếu trực tiếp
// migrations/001_init_schema.sql và migrations/003_course_content_fields.sql.
// ============================================================================

export async function insertCourse(
  client,
  { instructorId, title, description = '', category = 'general', status = 'draft' }
) {
  const { rows } = await client.query(
    `INSERT INTO courses (instructor_id, title, description, category, status)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, instructor_id, title, description, category, status`,
    [instructorId, title, description, category, status]
  );
  return rows[0];
}

export async function insertModule(client, { courseId, title, orderIndex = 0 }) {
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
  { moduleId, title, type = 'video', orderIndex = 0, required = true, contentUrl = null, content = null }
) {
  const { rows } = await client.query(
    `INSERT INTO lessons (module_id, title, type, order_index, required, content_url, content)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, module_id, title, type, order_index, required, content_url, content`,
    [moduleId, title, type, orderIndex, required, contentUrl, content]
  );
  return rows[0];
}

export async function insertEnrollment(client, { studentId, courseId, status = 'active' }) {
  const { rows } = await client.query(
    `INSERT INTO enrollments (student_id, course_id, status)
     VALUES ($1, $2, $3)
     RETURNING id, student_id, course_id, status`,
    [studentId, courseId, status]
  );
  return rows[0];
}