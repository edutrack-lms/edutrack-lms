const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;

const ISSUER = 'edutrack-lms';
const AUDIENCE = 'edutrack-lms-api';
const ROLES = ['student', 'instructor', 'admin'];

function tokenError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

// Nhận khóa từ cấu hình backend, không ghi khóa vào mã nguồn.
function createTokenService({ accessSecret, refreshSecret } = {}) {
  for (const secret of [accessSecret, refreshSecret]) {
    if (
      typeof secret !== 'string' ||
      Buffer.byteLength(secret, 'utf8') < 32
    ) {
      throw tokenError(
        'JWT_CONFIG_ERROR',
        'Mỗi khóa JWT phải có ít nhất 32 byte.'
      );
    }
  }

  if (accessSecret === refreshSecret) {
    throw tokenError(
      'JWT_CONFIG_ERROR',
      'Access token và refresh token phải dùng hai khóa khác nhau.'
    );
  }

  function issueTokenPair(user) {
    // user phải lấy từ DB sau khi xác thực, không lấy role từ request.
    if (
      !user ||
      typeof user.id !== 'string' ||
      user.id.trim().length === 0 ||
      !ROLES.includes(user.role)
    ) {
      throw tokenError(
        'INVALID_TOKEN_USER',
        'Thông tin người dùng để cấp token không hợp lệ.'
      );
    }

    const commonOptions = {
      algorithm: 'HS256',
      issuer: ISSUER,
      audience: AUDIENCE,
      subject: user.id
    };

    const accessToken = jwt.sign(
      { tokenType: 'access', role: user.role },
      accessSecret,
      {
        ...commonOptions,
        expiresIn: ACCESS_TTL_SECONDS,
        jwtid: randomUUID()
      }
    );

    const refreshToken = jwt.sign(
      { tokenType: 'refresh' },
      refreshSecret,
      {
        ...commonOptions,
        expiresIn: REFRESH_TTL_SECONDS,
        jwtid: randomUUID()
      }
    );

    return { accessToken, refreshToken };
  }

  function verifyToken(token, tokenType, secret, maxAge) {
    try {
      if (typeof token !== 'string' || token.length === 0) {
        throw new Error('Missing token');
      }

      const payload = jwt.verify(token, secret, {
        algorithms: ['HS256'],
        issuer: ISSUER,
        audience: AUDIENCE,
        maxAge
      });

      const now = Math.floor(Date.now() / 1000);

      if (
        typeof payload !== 'object' ||
        payload === null ||
        payload.tokenType !== tokenType ||
        typeof payload.sub !== 'string' ||
        payload.sub.trim().length === 0 ||
        typeof payload.jti !== 'string' ||
        payload.jti.length === 0 ||
        !Number.isInteger(payload.iat) ||
        !Number.isInteger(payload.exp) ||
        payload.iat > now ||
        payload.exp <= payload.iat ||
        payload.exp - payload.iat > maxAge
      ) {
        throw new Error('Invalid claims');
      }

      if (tokenType === 'access' && !ROLES.includes(payload.role)) {
        throw new Error('Invalid role');
      }

      return payload;
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        throw tokenError('TOKEN_EXPIRED', 'Token đã hết hạn.');
      }

      throw tokenError('INVALID_TOKEN', 'Token không hợp lệ.');
    }
  }

  function verifyAccessToken(token) {
    return verifyToken(
      token,
      'access',
      accessSecret,
      ACCESS_TTL_SECONDS
    );
  }

  function verifyRefreshToken(token) {
    return verifyToken(
      token,
      'refresh',
      refreshSecret,
      REFRESH_TTL_SECONDS
    );
  }

  return {
    issueTokenPair,
    verifyAccessToken,
    verifyRefreshToken
  };
}

module.exports = {
  createTokenService,
  ACCESS_TTL_SECONDS,
  REFRESH_TTL_SECONDS
};