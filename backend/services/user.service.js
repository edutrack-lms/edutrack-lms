const { hashPassword, verifyPassword } = require('./password.service');

function createServiceError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

const VALID_ROLES = ['student', 'instructor', 'admin'];
const VALID_STATUSES = ['active', 'suspended'];

// Chuẩn hóa email trước khi validate, so sánh hoặc lưu vào database.
function normalizeEmail(rawEmail) {
  if (typeof rawEmail !== 'string') {
    throw createServiceError('INVALID_EMAIL', 'Email không hợp lệ.');
  }

  return rawEmail.trim().toLowerCase();
}

// db là Pool hoặc Client của pg do bên gọi truyền vào.
async function createStudent(db, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw createServiceError(
      'INVALID_INPUT',
      'Thông tin tài khoản không hợp lệ.'
    );
  }

  const { name, password } = input;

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

  const email = normalizeEmail(input.email);

  // Kiểm tra định dạng cơ bản; API cần validate theo contract.
  if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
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

// Tra cứu theo email để đăng nhập.
// Cần password_hash để so khớp mật khẩu; không trả trực tiếp ra API.
// Trả về null nếu không tìm thấy người dùng.
async function findUserByEmail(db, rawEmail) {
  const email = normalizeEmail(rawEmail);

  try {
    const result = await db.query(
      `SELECT id, name, email, password_hash, role, status
       FROM users
       WHERE email = $1`,
      [email]
    );

    return result.rows[0] ?? null;
  } catch (error) {
    throw createServiceError(
      'USER_LOOKUP_FAILED',
      'Không thể tra cứu tài khoản theo email.'
    );
  }
}

// Tra cứu theo id để middleware xác thực kiểm tra người dùng hiện tại.
// Chỉ lấy thông tin cần thiết, không lấy password_hash.
// Trả về null nếu không tìm thấy người dùng.
async function findUserById(db, userId) {
  if (typeof userId !== 'string' || userId.trim().length === 0) {
    throw createServiceError('INVALID_INPUT', 'userId không hợp lệ.');
  }

  try {
    const result = await db.query(
      `SELECT id, name, email, role, status
       FROM users
       WHERE id = $1`,
      [userId]
    );

    return result.rows[0] ?? null;
  } catch (error) {
    throw createServiceError(
      'USER_LOOKUP_FAILED',
      'Không thể tra cứu tài khoản theo id.'
    );
  }
}

// Giữ hàm của M2 để API đăng nhập kiểm tra mật khẩu.
async function verifyUserPassword(user, password) {
  return verifyPassword(password, user && user.password_hash);
}

// Dùng khi đăng nhập và xác thực để kiểm tra trạng thái tài khoản.
function isActiveUser(userRow) {
  return !!userRow && userRow.status === 'active';
}

module.exports = {
  createStudent,
  findUserByEmail,
  findUserById,
  verifyUserPassword,
  normalizeEmail,
  isActiveUser,
  VALID_ROLES,
  VALID_STATUSES
};