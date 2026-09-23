const test = require('node:test');
const assert = require('node:assert/strict');
const { createAuthMiddleware } = require('../middleware/auth.middleware');
const { requireRoles } = require('../middleware/rbac.middleware');

test('auth middleware rejects suspended users', async () => {
  const middleware = createAuthMiddleware({
    db: {},
    tokenService: { verifyAccessToken: () => ({ sub: 'user-id' }) },
    findUserById: async () => ({ id: 'user-id', status: 'suspended' })
  });
  const req = { get: () => 'Bearer token' };
  let received;
  await middleware(req, {}, (error) => {
    received = error;
  });
  assert.equal(received.code, 'AUTH_ACCOUNT_INACTIVE');
});

test('RBAC middleware allows only configured roles', () => {
  const middleware = requireRoles('admin');
  let nextError;
  middleware({ auth: { user: { role: 'student' } } }, {}, (error) => {
    nextError = error;
  });
  assert.equal(nextError.code, 'FORBIDDEN');

  let called = false;
  middleware({ auth: { user: { role: 'admin' } } }, {}, () => {
    called = true;
  });
  assert.equal(called, true);
});
