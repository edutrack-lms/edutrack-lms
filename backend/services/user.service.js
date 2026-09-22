const { hashPassword, verifyPassword } = require('./password.service');

function createServiceError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

// MỚI THÊM — Role/status contract, đúng nguyên văn đã chốt với Quân.
const VALID_ROLES = ['student', 'instructor', 'admin'];
const VALID_STATUSES = ['active', 'suspended'];

// MỚI THÊM — chuẩn hóa email: trim + lowercase, đúng contract.
// Dùng hàm này ở MỌI nơi trước khi validate/so sánh/lưu email, để
// "A@X.com" và " a@x.com " luôn được coi là cùng một địa chỉ.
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

  // SỬA: chuẩn hóa email TRƯỚC khi validate định dạng, để " A@X.com "
  // không bị coi là hợp lệ theo cách khác với "a@x.com" đã lưu trong DB.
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

// MỚI THÊM — Quân dùng hàm này ở bước login (cần password_hash để so sánh)
// và ở middleware xác thực (tìm lại user theo id trong token).
// Trả về null nếu không tìm thấy, KHÔNG ném lỗi cho trường hợp này —
// "không tìm thấy" là kết quả hợp lệ, không phải lỗi hệ thống.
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

// MỚI THÊM — lookup theo id, dùng trong middleware xác thực JWT
// (payload.sub -> tìm lại user hiện tại để kiểm tra status còn active không).
async function findUserById(db, userId) {
  if (typeof userId !== 'string' || userId.trim().length === 0) {
    throw createServiceError('INVALID_INPUT', 'userId không hợp lệ.');
  }

  try {
    const result = await db.query(
      `SELECT id, name, email, password_hash, role, status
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

// MỚI THÊM — Quân gọi hàm này ở bước login và ở middleware xác thực để
// chặn user 'suspended' đăng nhập hoặc gọi API được bảo vệ.
function isActiveUser(userRow) {
  return !!userRow && userRow.status === 'active';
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
<<<<<<< HEAD
  normalizeEmail,
  isActiveUser,
  VALID_ROLES,
  VALID_STATUSES
=======
  verifyUserPassword
>>>>>>> origin/minhquan006-complete-backend-auth-api
};
