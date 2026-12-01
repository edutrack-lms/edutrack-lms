const express = require('express');
const cors = require('cors');
const { randomUUID } = require('node:crypto');
require('./config/load-env');
const { pool } = require('./config/db');
const { createTokenService } = require('./services/token.service');
const { createAuthRouter } = require('./routes/auth.routes');
const { createCourseRouter } = require('./routes/course.routes');
const { createProgressRouter } = require('./routes/progress.routes');
const { createWatchSessionRouter } = require('./routes/watch-session.routes');
const { createAdvancedAnalyticsRouter } = require('./routes/advanced-analytics.routes');
const { createContentReadRouter } = require('./routes/content-read.routes');

const { createQuizRouter } = require('./routes/quiz.routes');

const port = process.env.PORT || 3000;

function createApp({ db = pool, tokenService, progressLogger, advancedAnalytics } = {}) {
  const app = express();

  app.use(cors({
    origin: 'http://localhost:5173',
    credentials: true
  }));

  app.use((req, res, next) => {
    req.requestId = req.get('x-request-id') || `req_${randomUUID()}`;
    res.set('x-request-id', req.requestId);
    next();
  });
  app.use(express.json({ limit: '32kb' }));
  app.use('/api/v1/auth', createAuthRouter({ db, tokenService }));
  app.use('/api/v1/courses', createCourseRouter({ db, tokenService }));
  app.use('/api/v1/courses', createAdvancedAnalyticsRouter({ db, tokenService, advancedAnalytics }));
  app.use('/api/v1/lessons', createProgressRouter({ db, tokenService, logger: progressLogger }));
  app.use('/api/v1/lessons', createWatchSessionRouter({ db, tokenService }));

  app.use('/api/v1', createContentReadRouter({ db, tokenService }));
  app.use('/api/v1', createQuizRouter({ db, tokenService }));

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
    if (res.headersSent) {
      return next(error);
    }

    const isMalformedJson =
      error instanceof SyntaxError && error.type === 'entity.parse.failed';
    const isPayloadTooLarge = error.type === 'entity.too.large';
    const status = Number.isInteger(error.status)
      ? error.status
      : isMalformedJson
        ? 400
        : isPayloadTooLarge
          ? 413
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
    // Feature-disabled is an intentional public 503; driver/unexpected 5xx codes
    // are internal details, even when the driver supplies error.code.
    const isFeatureDisabled = status === 503 && error.code === 'ADVANCED_ANALYTICS_DISABLED';
    const code = status >= 500 && !isFeatureDisabled
      ? 'INTERNAL_ERROR'
      : isMalformedJson
      ? 'INVALID_JSON'
      : isPayloadTooLarge
        ? 'PAYLOAD_TOO_LARGE'
        : error.code || (status === 400 ? 'INVALID_REQUEST' : 'INTERNAL_ERROR');
    const message = isMalformedJson
      ? 'Nội dung JSON không hợp lệ.'
      : isPayloadTooLarge
        ? 'Kích thước payload vượt quá giới hạn cho phép.'
        : error.code === 'TOKEN_EXPIRED'
          ? 'Token đã hết hạn.'
          : error.code === 'INVALID_TOKEN'
            ? 'Token không hợp lệ.'
        : status >= 500
          ? 'Đã xảy ra lỗi máy chủ.'
          : error.message;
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
  const server = app.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });

  const stop = () => {
    server.close(async () => {
      await pool.end();
    });
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

module.exports = { createApp, pool };
