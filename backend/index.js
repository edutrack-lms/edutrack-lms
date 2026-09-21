const express = require('express');
const { Pool } = require('pg');
const { randomUUID } = require('node:crypto');
require('dotenv').config();
const { createTokenService } = require('./services/token.service');
const { createAuthRouter } = require('./routes/auth.routes');

const port = process.env.PORT || 3000;

// Khởi tạo kết nối database từ biến môi trường
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

function createApp({ db = pool, tokenService } = {}) {
  const app = express();

  app.use(express.json({ limit: '32kb' }));
  app.use((req, res, next) => {
    req.requestId = req.get('x-request-id') || `req_${randomUUID()}`;
    res.set('x-request-id', req.requestId);
    next();
  });
  app.use('/api/v1/auth', createAuthRouter({ db, tokenService }));

  app.get('/health', async (req, res) => {
    try {
      await db.query('SELECT 1');
      res.status(200).json({ status: 'OK', message: 'Database connected' });
    } catch (error) {
      res.status(500).json({
        code: 'HEALTHCHECK_FAILED',
        message: 'Database unavailable.',
        requestId: req.requestId
      });
    }
  });

  app.use((req, res, next) => {
    const error = new Error('Không tìm thấy tài nguyên.');
    error.code = 'NOT_FOUND';
    error.status = 404;
    next(error);
  });

  app.use((error, req, res, next) => {
    const status = Number.isInteger(error.status)
      ? error.status
      : error instanceof SyntaxError && error.status === 400
        ? 400
      : error.code === 'EMAIL_ALREADY_EXISTS'
        ? 409
        : error.code === 'FORBIDDEN'
          ? 403
          : error.code === 'AUTH_REQUIRED' ||
              error.code === 'INVALID_TOKEN' ||
              error.code === 'TOKEN_EXPIRED' ||
              error.code === 'AUTH_ACCOUNT_INACTIVE'
            ? 401
            : 500;
    const code = error.code || (status === 400 ? 'INVALID_REQUEST' : 'INTERNAL_ERROR');
    const message = status >= 500 ? 'Đã xảy ra lỗi máy chủ.' : error.message;
    res.status(status).json({ code, message, requestId: req.requestId });
  });

  return app;
}

if (require.main === module) {
  const tokenService = createTokenService({
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET
  });
  const app = createApp({ tokenService });
  app.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });
}

module.exports = { createApp, pool };