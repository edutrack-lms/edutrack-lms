/**
 * Seed dữ liệu test: 1 student, 1 instructor, 1 admin, 1 user suspended.
 *
 * CHỈ DÙNG CHO LOCAL/TEST — KHÔNG chạy script này nhắm vào database production.
 * Đây KHÔNG phải migration: không nằm trong /migrations, không được CI hay
 * quy trình deploy tự động gọi.
 *
 * Chạy từ thư mục gốc repo: node scripts/seed-auth-users.js
 */
require('dotenv').config();

const { pool } = require('../backend/config/db');
const { hashPassword } = require('../backend/services/password.service');
const { createStudent } = require('../backend/services/user.service');

// Ưu tiên lấy mật khẩu seed từ biến môi trường.
// Giá trị mặc định chỉ dành cho local/test, không in mật khẩu ra log.
const SEED_PASSWORD = process.env.SEED_TEST_PASSWORD || 'LocalTest123!';

if (!process.env.SEED_TEST_PASSWORD) {
  console.warn(
    '[seed] Không tìm thấy SEED_TEST_PASSWORD trong .env — dùng mật khẩu mặc định CHỈ DÀNH CHO LOCAL/TEST.'
  );
  console.warn('[seed] Không chạy script này nhắm vào database production.');
}

async function seedStudent() {
  try {
    const user = await createStudent(pool, {
      name: 'Seed Student',
      email: 'seed.student@edutrack.local',
      password: SEED_PASSWORD
    });

    console.log(`[seed] Đã tạo student: ${user.email}`);
  } catch (error) {
    if (error.code === 'EMAIL_ALREADY_EXISTS') {
      console.log('[seed] seed.student@edutrack.local đã tồn tại — bỏ qua.');
    } else {
      throw error;
    }
  }
}

// createStudent() chỉ tạo role='student'.
// Các tài khoản test khác được tạo trực tiếp bằng script này.
async function seedNonStudentRoles() {
  const passwordHash = await hashPassword(SEED_PASSWORD);

  const users = [
    {
      name: 'Seed Instructor',
      email: 'seed.instructor@edutrack.local',
      role: 'instructor',
      status: 'active'
    },
    {
      name: 'Seed Admin',
      email: 'seed.admin@edutrack.local',
      role: 'admin',
      status: 'active'
    },
    {
      name: 'Seed Suspended',
      email: 'seed.suspended@edutrack.local',
      role: 'student',
      status: 'suspended'
    }
  ];

  for (const user of users) {
    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, role, status)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (email) DO NOTHING
       RETURNING id`,
      [user.name, user.email, passwordHash, user.role, user.status]
    );

    const outcome = result.rowCount > 0
      ? 'đã tạo mới'
      : 'đã tồn tại từ trước (bỏ qua)';

    console.log(
      `[seed] ${user.email} (${user.role}/${user.status}) — ${outcome}`
    );
  }
}

async function seed() {
  try {
    await seedStudent();
    await seedNonStudentRoles();

    console.log('[seed] Đã seed xong các tài khoản test.');
  } finally {
    // Đóng kết nối cả khi thành công hoặc xảy ra lỗi.
    await pool.end();
  }
}

seed().catch(() => {
  // Không ghi chi tiết lỗi có thể chứa dữ liệu nhạy cảm.
  console.error('[seed] Không thể hoàn tất seed dữ liệu test.');
  process.exitCode = 1;
});
