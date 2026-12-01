const express = require('express');
const { createAuthMiddleware } = require('../middleware/auth.middleware');
const { findUserById } = require('../services/user.service');
const { readLesson, readCourseProgress } = require('../services/content-read.service');

function createContentReadRouter({ db, tokenService }) {
  const router = express.Router();
  const authenticate = createAuthMiddleware({ db, tokenService, findUserById });
  const noStore = (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); };

  router.get('/lessons/:lessonId', noStore, authenticate, async (req, res, next) => {
    try { res.json(await readLesson(db, req.params.lessonId, req.auth.user, req.query)); }
    catch (error) { next(error); }
  });
  router.get('/courses/:courseId/progress', noStore, authenticate, async (req, res, next) => {
    try { res.json(await readCourseProgress(db, req.params.courseId, req.auth.user, req.query)); }
    catch (error) { next(error); }
  });
  return router;
}

module.exports = { createContentReadRouter };
