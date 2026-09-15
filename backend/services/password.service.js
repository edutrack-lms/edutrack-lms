const bcrypt = require('bcrypt');

const BCRYPT_COST = 12;
const MAX_PASSWORD_BYTES = 72;

// Hash mật khẩu trước khi lưu vào database.
async function hashPassword(password) {
  if (typeof password !== 'string' || [...password].length < 8) {
    const error = new Error('Mật khẩu phải có ít nhất 8 ký tự.');
    error.code = 'INVALID_PASSWORD';
    throw error;
  }

  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    const error = new Error('Mật khẩu không được vượt quá 72 byte UTF-8.');
    error.code = 'INVALID_PASSWORD';
    throw error;
  }

  return bcrypt.hash(password, BCRYPT_COST);
}

// So sánh mật khẩu nhập vào với hash đã lưu.
async function verifyPassword(password, passwordHash) {
  if (
    typeof password !== 'string' ||
    password.length === 0 ||
    Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES ||
    typeof passwordHash !== 'string' ||
    passwordHash.length === 0
  ) {
    return false;
  }

  return bcrypt.compare(password, passwordHash);
}

module.exports = {
  BCRYPT_COST,
  hashPassword,
  verifyPassword
};
