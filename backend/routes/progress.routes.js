const express = require('express');
const { randomUUID } = require('node:crypto');
const { createAuthMiddleware } = require('../middleware/auth.middleware');
const { requireRoles } = require('../middleware/rbac.middleware');
const { findUserById } = require('../services/user.service');
const { updateLessonProgress } = require('../services/progress.service');

function writeLog(logger, level, event) {
  // Log-only: logging failure must not turn a committed write into an API error.
  try {
    const pending = logger[level](JSON.stringify(event));
    if (pending && typeof pending.catch === 'function') pending.catch(() => {});
  } catch { /* Best effort; no durable/exactly-once event delivery in Sprint 4. */ }
}

function createProgressRouter({ db, tokenService, logger = console }) {
  const router = express.Router();
  const authenticate = createAuthMiddleware({ db, tokenService, findUserById });
  router.post('/:lessonId/progress', authenticate, requireRoles('student'), async (req, res, next) => {
    try {
      const result = await updateLessonProgress(db, req.params.lessonId, req.body, req.auth.user);
      const { positionPercent, ...context } = result.context;
      const base = { ...context, timestamp: new Date().toISOString(), requestId: req.requestId };
      // No sessionId, watch time, client timestamp, URL, token or raw request body.
      writeLog(logger, 'info', { ...base, eventId: randomUUID(), eventName: 'video_progress_updated',
        metadata: { positionPercent } });
      if (result.completedNow) {
        writeLog(logger, 'info', { ...base, eventId: randomUUID(), eventName: 'video_completed',
          metadata: { thresholdRatio: 0.9, isSticky: true } });
      }
      res.json(result.progress);
    } catch (error) {
      if (error.code === 'INVALID_PROGRESS') {
        writeLog(logger, 'warn', { eventId: randomUUID(), eventName: 'video_progress_rejected',
          timestamp: new Date().toISOString(), requestId: req.requestId,
          studentId: req.auth.user.id, lessonId: req.params.lessonId, code: error.code });
      }
      next(error);
    }
  });
  return router;
}

module.exports = { createProgressRouter, writeLog };
