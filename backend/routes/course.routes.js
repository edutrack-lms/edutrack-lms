const express = require('express');
const { createAuthMiddleware } = require('../middleware/auth.middleware');
const { createOptionalAuthMiddleware } = require('../middleware/optional-auth.middleware');
const { findUserById } = require('../services/user.service');
const course = require('../services/course.service');

function createCourseRouter({ db, tokenService }) {
  const router = express.Router();
  const authenticate = createAuthMiddleware({ db, tokenService, findUserById });
  const optionalAuthenticate = createOptionalAuthMiddleware({ db, tokenService });
  const requireAuthor = (req, res, next) => {
    if (!req.auth || !['instructor', 'admin'].includes(req.auth.user.role)) {
      const error = course.serviceError('FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.', 403);
      return next(error);
    }
    return next();
  };
  const ownerOrAdmin = (row, req, next) => {
    if (req.auth.user.role !== 'admin' && row.instructor_id !== req.auth.user.id) {
      next(course.serviceError('FORBIDDEN', 'Bạn không có quyền với tài nguyên này.', 403));
      return true;
    }
    return false;
  };

  router.get('/', async (req, res, next) => {
    try {
      const page = Number.parseInt(req.query.page || '1', 10);
      const limit = Number.parseInt(req.query.limit || '10', 10);
      if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw course.serviceError('INVALID_REQUEST', 'page và limit không hợp lệ.');
      }
      res.json(await course.listPublishedCourses(db, page, limit, req.query.category));
    } catch (error) { next(error); }
  });

  router.get('/:courseId', optionalAuthenticate, async (req, res, next) => {
    try {
      const row = await course.findCourse(db, req.params.courseId);
      if (!row) throw course.serviceError('NOT_FOUND', 'Không tìm thấy khóa học.', 404);
      const isPrivileged = req.auth && (req.auth.user.role === 'admin' || req.auth.user.id === row.instructor_id);
      if (row.status !== 'published' && !isPrivileged) {
        throw course.serviceError('NOT_FOUND', 'Không tìm thấy khóa học.', 404);
      }
      const isEnrolled = req.auth?.user.role === 'student'
        ? await course.isCourseEnrolled(db, req.params.courseId, req.auth.user.id)
        : false;
      res.json(await course.findCourseWithContent(
        db,
        req.params.courseId,
        Boolean(isPrivileged || isEnrolled)
      ));
    } catch (error) { next(error); }
  });

  router.post('/', authenticate, requireAuthor, async (req, res, next) => {
    try { res.status(201).json(await course.createCourse(db, req.auth.user.id, course.validateCourseInput(req.body))); }
    catch (error) { next(error); }
  });

  router.post('/:courseId/enroll', authenticate, async (req, res, next) => {
    try {
      if (req.auth.user.role !== 'student') {
        throw course.serviceError('FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.', 403);
      }
      const enrollment = await course.enrollCourse(db, req.params.courseId, req.auth.user.id);
      res.status(201).json(enrollment);
    } catch (error) { next(error); }
  });

  router.patch('/:courseId', authenticate, requireAuthor, async (req, res, next) => {
    try {
      const row = await course.findCourse(db, req.params.courseId);
      if (!row) throw course.serviceError('NOT_FOUND', 'Không tìm thấy khóa học.', 404);
      if (ownerOrAdmin(row, req, next)) return;
      res.json(await course.updateCourse(db, req.params.courseId, course.validateCourseInput(req.body, true)));
    } catch (error) { next(error); }
  });

  router.delete('/:courseId', authenticate, requireAuthor, async (req, res, next) => {
    try {
      const row = await course.findCourse(db, req.params.courseId);
      if (!row) throw course.serviceError('NOT_FOUND', 'Không tìm thấy khóa học.', 404);
      if (ownerOrAdmin(row, req, next)) return;
      await db.query('DELETE FROM courses WHERE id = $1', [req.params.courseId]);
      res.status(204).send();
    } catch (error) { next(error); }
  });

  router.post('/:courseId/modules', authenticate, requireAuthor, async (req, res, next) => {
    try {
      const row = await course.findCourse(db, req.params.courseId);
      if (!row) throw course.serviceError('NOT_FOUND', 'Không tìm thấy khóa học.', 404);
      if (ownerOrAdmin(row, req, next)) return;
      const input = course.validateContentInput(req.body, false);
      const result = await db.query(
        `INSERT INTO modules (course_id, title, order_index) VALUES ($1, $2, $3) RETURNING id, course_id, title, order_index`,
        [req.params.courseId, input.title, input.orderIndex]
      );
      res.status(201).json(course.mapModule(result.rows[0]));
    } catch (error) { next(error); }
  });

  router.patch('/modules/:moduleId', authenticate, requireAuthor, moduleMutation(db, req => req.params.moduleId, req => req.body, false));
  router.delete('/modules/:moduleId', authenticate, requireAuthor, moduleDelete(db));
  router.post('/modules/:moduleId/lessons', authenticate, requireAuthor, lessonCreate(db));
  router.patch('/lessons/:lessonId', authenticate, requireAuthor, lessonMutation(db));
  router.delete('/lessons/:lessonId', authenticate, requireAuthor, lessonDelete(db));
  return router;
}

function moduleMutation(db, id, body, isLesson) {
  return async (req, res, next) => {
    try {
      course.assertUuid(id(req), isLesson ? 'lessonId' : 'moduleId');
      if (isLesson) {
        const lessonResult = await db.query(`SELECT l.id, l.module_id, c.instructor_id FROM lessons l JOIN modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id WHERE l.id = $1`, [id(req)]);
        const lessonRow = lessonResult.rows[0];
        if (!lessonRow) throw course.serviceError('NOT_FOUND', 'Không tìm thấy lesson.', 404);
        if (req.auth.user.role !== 'admin' && req.auth.user.id !== lessonRow.instructor_id) throw course.serviceError('FORBIDDEN', 'Bạn không có quyền với tài nguyên này.', 403);
        const input = course.validateContentInput(body(req), true, true);
        const fieldMap = { orderIndex: 'order_index', contentUrl: 'content_url' };
        const keys = Object.keys(input); const updates = keys.map(k => fieldMap[k] || k); const values = keys.map(k => input[k]); values.push(id(req));
        const result2 = await db.query(`UPDATE lessons SET ${updates.map((k,i) => `${k} = $${i+1}`).join(', ')} WHERE id = $${values.length} RETURNING id,module_id,title,type,order_index,required,content,content_url`, values);
        return res.json(course.mapLesson(result2.rows[0], true));
      }
      const result = await db.query(`SELECT m.id, m.course_id, c.instructor_id FROM modules m JOIN courses c ON c.id = m.course_id WHERE m.id = $1`, [id(req)]);
      const row = result.rows[0]; if (!row) throw course.serviceError('NOT_FOUND', 'Không tìm thấy module.', 404);
      if (req.auth.user.role !== 'admin' && req.auth.user.id !== row.instructor_id) throw course.serviceError('FORBIDDEN', 'Bạn không có quyền với tài nguyên này.', 403);
      const input = course.validateContentInput(body(req), true, isLesson);
      const fieldMap = { orderIndex: 'order_index', contentUrl: 'content_url' };
      const updates = Object.keys(input).map(k => fieldMap[k] || k);
      const values = Object.keys(input).map(k => input[k]); values.push(id(req));
      const table = isLesson ? 'lessons' : 'modules';
      const returning = isLesson ? 'id,module_id,title,type,order_index,required,content,content_url' : 'id,course_id,title,order_index';
      const result2 = await db.query(`UPDATE ${table} SET ${updates.map((k,i) => `${k} = $${i+1}`).join(', ')} WHERE id = $${values.length} RETURNING ${returning}`, values);
      res.json(isLesson ? course.mapLesson(result2.rows[0], true) : course.mapModule(result2.rows[0]));
    } catch (error) { next(error); }
  };
}

function moduleDelete(db) {
  return async (req, res, next) => {
    try {
      course.assertUuid(req.params.moduleId, 'moduleId');
      const result = await db.query(`SELECT m.id, c.instructor_id FROM modules m JOIN courses c ON c.id = m.course_id WHERE m.id = $1`, [req.params.moduleId]);
      const row = result.rows[0]; if (!row) throw course.serviceError('NOT_FOUND', 'Không tìm thấy module.', 404);
      if (req.auth.user.role !== 'admin' && req.auth.user.id !== row.instructor_id) throw course.serviceError('FORBIDDEN', 'Bạn không có quyền với tài nguyên này.', 403);
      await db.query('DELETE FROM modules WHERE id = $1', [req.params.moduleId]); res.status(204).send();
    } catch (error) { next(error); }
  };
}

function lessonCreate(db) {
  return async (req, res, next) => {
    try {
      course.assertUuid(req.params.moduleId, 'moduleId');
      const result = await db.query(`SELECT m.id, c.instructor_id FROM modules m JOIN courses c ON c.id = m.course_id WHERE m.id = $1`, [req.params.moduleId]);
      const row = result.rows[0]; if (!row) throw course.serviceError('NOT_FOUND', 'Không tìm thấy module.', 404);
      if (req.auth.user.role !== 'admin' && req.auth.user.id !== row.instructor_id) throw course.serviceError('FORBIDDEN', 'Bạn không có quyền với tài nguyên này.', 403);
      const input = course.validateContentInput(req.body, false, true);
      const inserted = await db.query(`INSERT INTO lessons (module_id, title, type, order_index, required, content, content_url) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id,module_id,title,type,order_index,required,content,content_url`, [req.params.moduleId,input.title,input.type,input.orderIndex,input.required ?? true,input.content ?? null,input.contentUrl ?? null]);
      res.status(201).json(course.mapLesson(inserted.rows[0], true));
    } catch (error) { next(error); }
  };
}

function lessonMutation(db) {
  return moduleMutation(db, req => req.params.lessonId, req => req.body, true);
}
function lessonDelete(db) {
  return async (req, res, next) => {
    try {
      course.assertUuid(req.params.lessonId, 'lessonId');
      const result = await db.query(`SELECT l.id, c.instructor_id FROM lessons l JOIN modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id WHERE l.id = $1`, [req.params.lessonId]);
      const row = result.rows[0]; if (!row) throw course.serviceError('NOT_FOUND', 'Không tìm thấy lesson.', 404);
      if (req.auth.user.role !== 'admin' && req.auth.user.id !== row.instructor_id) throw course.serviceError('FORBIDDEN', 'Bạn không có quyền với tài nguyên này.', 403);
      await db.query('DELETE FROM lessons WHERE id = $1', [req.params.lessonId]); res.status(204).send();
    } catch (error) { next(error); }
  };
}

module.exports = { createCourseRouter };
