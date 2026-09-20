const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { randomBytes, randomUUID } = require('node:crypto');

const {
  createTokenService
} = require('../services/token.service');

// Khóa ngẫu nhiên chỉ dùng trong kiểm thử.
const accessSecret = randomBytes(32).toString('hex');
const refreshSecret = randomBytes(32).toString('hex');

const service = createTokenService({
  accessSecret,
  refreshSecret
});

const user = {
  id: randomUUID(),
  role: 'student'
};

// Tạo token có thể tùy chỉnh để kiểm tra các trường hợp lỗi.
function makeToken(type, claims = {}, options = {}) {
  const now = Math.floor(Date.now() / 1000);
  const ttl = type === 'access' ? 900 : 604800;

  const payload = {
    tokenType: type,
    ...(type === 'access' ? { role: 'student' } : {}),
    sub: user.id,
    jti: randomUUID(),
    iat: now,
    exp: now + ttl,
    ...claims
  };

  // Xóa hẳn thuộc tính undefined để tạo token thực sự thiếu exp.
  for (const key of Object.keys(payload)) {
    if (payload[key] === undefined) {
      delete payload[key];
    }
  }

  return jwt.sign(
    payload,
    type === 'access' ? accessSecret : refreshSecret,
    {
      algorithm: 'HS256',
      issuer: 'edutrack-lms',
      audience: 'edutrack-lms-api',
      ...options
    }
  );
}

test('Cấp và verify token cho đủ ba role', () => {
  for (const role of ['student', 'instructor', 'admin']) {
    const pair = service.issueTokenPair({
      id: user.id,
      role
    });

    const access = service.verifyAccessToken(pair.accessToken);
    const refresh = service.verifyRefreshToken(pair.refreshToken);

    assert.equal(access.sub, user.id);
    assert.equal(access.role, role);
    assert.equal(access.tokenType, 'access');
    assert.equal(access.exp - access.iat, 900);

    assert.equal(refresh.sub, user.id);
    assert.equal(refresh.tokenType, 'refresh');
    assert.equal(refresh.exp - refresh.iat, 604800);
  }
});

test('Từ chối dùng nhầm access và refresh token', () => {
  const pair = service.issueTokenPair(user);

  assert.throws(
    () => service.verifyAccessToken(pair.refreshToken),
    { code: 'INVALID_TOKEN' }
  );

  assert.throws(
    () => service.verifyRefreshToken(pair.accessToken),
    { code: 'INVALID_TOKEN' }
  );
});

test('Từ chối token có chữ ký sai', () => {
  const otherService = createTokenService({
    accessSecret: randomBytes(32).toString('hex'),
    refreshSecret: randomBytes(32).toString('hex')
  });

  const pair = otherService.issueTokenPair(user);

  assert.throws(
    () => service.verifyAccessToken(pair.accessToken),
    { code: 'INVALID_TOKEN' }
  );

  assert.throws(
    () => service.verifyRefreshToken(pair.refreshToken),
    { code: 'INVALID_TOKEN' }
  );
});

test('Từ chối cả hai loại token đã hết hạn', () => {
  const now = Math.floor(Date.now() / 1000);

  const claims = {
    iat: now - 60,
    exp: now - 10
  };

  const accessToken = makeToken('access', claims);
  const refreshToken = makeToken('refresh', claims);

  assert.throws(
    () => service.verifyAccessToken(accessToken),
    { code: 'TOKEN_EXPIRED' }
  );

  assert.throws(
    () => service.verifyRefreshToken(refreshToken),
    { code: 'TOKEN_EXPIRED' }
  );
});

test('Từ chối token thiếu hoặc sai định dạng', () => {
  for (const token of [undefined, null, '', 'not-a-jwt']) {
    assert.throws(
      () => service.verifyAccessToken(token),
      { code: 'INVALID_TOKEN' }
    );

    assert.throws(
      () => service.verifyRefreshToken(token),
      { code: 'INVALID_TOKEN' }
    );
  }
});

test('Từ chối token sai issuer, audience hoặc thuật toán', () => {
  const invalidOptions = [
    { issuer: 'wrong-issuer' },
    { audience: 'wrong-audience' },
    { algorithm: 'HS384' }
  ];

  for (const options of invalidOptions) {
    const accessToken = makeToken('access', {}, options);
    const refreshToken = makeToken('refresh', {}, options);

    assert.throws(
      () => service.verifyAccessToken(accessToken),
      { code: 'INVALID_TOKEN' }
    );

    assert.throws(
      () => service.verifyRefreshToken(refreshToken),
      { code: 'INVALID_TOKEN' }
    );
  }
});

test('Từ chối sai loại token dù chữ ký đúng', () => {
  // Ký bằng khóa access nhưng khai báo loại refresh.
  const accessToken = makeToken('access', {
    tokenType: 'refresh'
  });

  assert.throws(
    () => service.verifyAccessToken(accessToken),
    { code: 'INVALID_TOKEN' }
  );

  // Ký bằng khóa refresh nhưng khai báo loại access.
  const refreshToken = makeToken('refresh', {
    tokenType: 'access'
  });

  assert.throws(
    () => service.verifyRefreshToken(refreshToken),
    { code: 'INVALID_TOKEN' }
  );
});

test('Từ chối token thiếu exp hoặc có thời hạn vượt giới hạn', () => {
  const now = Math.floor(Date.now() / 1000);

  for (const type of ['access', 'refresh']) {
    const ttl = type === 'access' ? 900 : 604800;

    const verify = type === 'access'
      ? service.verifyAccessToken
      : service.verifyRefreshToken;

    const missingExpToken = makeToken(type, {
      exp: undefined
    });

    assert.throws(
      () => verify(missingExpToken),
      { code: 'INVALID_TOKEN' }
    );

    const excessiveLifetimeToken = makeToken(type, {
      iat: now,
      exp: now + ttl + 60
    });

    assert.throws(
      () => verify(excessiveLifetimeToken),
      { code: 'INVALID_TOKEN' }
    );
  }
});

test('Từ chối role không hợp lệ khi cấp và verify token', () => {
  for (const role of ['owner', 'STUDENT', '', undefined, null]) {
    assert.throws(
      () => service.issueTokenPair({
        id: user.id,
        role
      }),
      { code: 'INVALID_TOKEN_USER' }
    );

    const token = makeToken('access', { role });

    assert.throws(
      () => service.verifyAccessToken(token),
      { code: 'INVALID_TOKEN' }
    );
  }
});

test('Từ chối cấu hình thiếu khóa, khóa ngắn hoặc trùng nhau', () => {
  const invalidConfigs = [
    undefined,
    {},
    { accessSecret },
    { refreshSecret },
    {
      accessSecret: 'short',
      refreshSecret
    },
    {
      accessSecret,
      refreshSecret: 'short'
    },
    {
      accessSecret,
      refreshSecret: accessSecret
    }
  ];

  for (const config of invalidConfigs) {
    assert.throws(
      () => createTokenService(config),
      { code: 'JWT_CONFIG_ERROR' }
    );
  }
});