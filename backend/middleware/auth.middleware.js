function createAuthMiddleware({ tokenService, findUserById, db }) {
  if (!tokenService || typeof findUserById !== 'function' || !db) {
    throw new Error('Auth middleware dependencies are required.');
  }

  return async function authenticate(req, res, next) {
    try {
      const header = req.get('authorization') || '';
      const match = /^Bearer\s+(\S+)$/.exec(header);

      if (!match) {
        const error = new Error('Authorization token is required.');
        error.code = 'AUTH_REQUIRED';
        throw error;
      }

      const claims = tokenService.verifyAccessToken(match[1]);
      const user = await findUserById(db, claims.sub);

      if (!user || user.status !== 'active') {
        const error = new Error('Tài khoản không hoạt động.');
        error.code = 'AUTH_ACCOUNT_INACTIVE';
        throw error;
      }

      req.auth = { claims, user };
      next();
    } catch (error) {
      next(error);
    }
  };
}

module.exports = { createAuthMiddleware };
