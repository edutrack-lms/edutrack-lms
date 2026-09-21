const { hashPassword, verifyPassword } = require('./password.service');

function createServiceError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

// db là Pool hoặc Client của pg do bên gọi truyền vào.
async function createStudent(db, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw createServiceError(
      'INVALID_INPUT',
      'Thông tin tài khoản không hợp lệ.'
    );
  }

  const { name, email, password } = input;

  if (
    typeof name !== 'string' ||
    name.trim().length === 0 ||
    [...name.trim()].length > 255
  ) {
    throw createServiceError(
      'INVALID_NAME',
      'Tên phải có từ 1 đến 255 ký tự.'
    );
  }

  // Kiểm tra định dạng cơ bản; API cần validate theo contract.
  if (
    typeof email !== 'string' ||
    email.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw createServiceError(
      'INVALID_EMAIL',
      'Email không hợp lệ.'
    );
  }

  const passwordHash = await hashPassword(password);

  try {
    const result = await db.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'student')
       ON CONFLICT (email) DO NOTHING
       RETURNING id, name, email, role`,
      [name.trim(), email, passwordHash]
    );

    if (result.rowCount === 0) {
      throw createServiceError(
        'EMAIL_ALREADY_EXISTS',
        'Email đã được sử dụng.'
      );
    }

    return result.rows[0];
  } catch (error) {
    if (error.code === 'EMAIL_ALREADY_EXISTS') {
      throw error;
    }

    // Không chuyển tiếp chi tiết lỗi DB có thể chứa dữ liệu nhạy cảm.
    throw createServiceError(
      'USER_CREATE_FAILED',
      'Không thể tạo tài khoản.'
    );
  }
}

async function findUserByEmail(db, email) {
  const result = await db.query(
    `SELECT id, name, email, role, status, password_hash
     FROM users
     WHERE email = $1`,
    [email]
  );
  return result.rows[0] || null;
}

async function findUserById(db, id) {
  const result = await db.query(
    `SELECT id, name, email, role, status
     FROM users
     WHERE id = $1`,
    [id]
  );
  return result.rows[0] || null;
}

async function verifyUserPassword(user, password) {
  return verifyPassword(password, user && user.password_hash);
}

module.exports = {
  createStudent,
  findUserByEmail,
  findUserById,
  verifyUserPassword
};
