const { findUserById } = require('../services/user.service');

function createOptionalAuthMiddleware({ tokenService, db }) {
  if (!tokenService || !db) {
    throw new Error('Optional auth middleware dependencies are required.');
  }

  return async function optionalAuthenticate(req, res, next) {
    const header = req.get('authorization');
    if (!header) return next();

    const match = /^Bearer\s+(\S+)$/.exec(header);
    if (!match) {
      const error = new Error('Authorization token is required.');
      error.code = 'AUTH_REQUIRED';
      error.status = 401;
      return next(error);
    }

    try {
      const claims = tokenService.verifyAccessToken(match[1]);
      const user = await findUserById(db, claims.sub);
      if (!user || user.status !== 'active') {
        const error = new Error('Tài khoản không hoạt động.');
        error.code = 'AUTH_ACCOUNT_INACTIVE';
        error.status = 401;
        throw error;
      }
      req.auth = { claims, user };
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = { createOptionalAuthMiddleware };
