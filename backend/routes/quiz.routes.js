const express = require('express');
const { createAuthMiddleware } = require('../middleware/auth.middleware');
const { findUserById } = require('../services/user.service');
const { serviceError } = require('../services/course.service');
const quiz = require('../services/quiz.service');
const summary = require('../services/course-summary.service');
function pagination(query) {
    const parse = (value, fallback) => value === undefined ? fallback : (typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN);
    const page = parse(query.page, 1), limit = parse(query.limit, 20);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100 || !Number.isSafeInteger((page - 1) * limit))
        throw serviceError('INVALID_REQUEST', 'page/limit không hợp lệ.');
    return [page, limit];
}
function createQuizRouter({ db, tokenService }) {
    const r = express.Router();
    r.use(createAuthMiddleware({ db, tokenService, findUserById }));
    const wrap = fn => async (req, res, next) => { try {
        await fn(req, res);
    }
    catch (e) {
        next(e);
    } };
    r.post('/lessons/:lessonId/quiz', wrap(async (q, s) => s.status(201).json(await quiz.create(db, q.params.lessonId, q.body, q.auth.user))));
    r.get('/quizzes/:quizId', wrap(async (q, s) => s.json(await quiz.read(db, q.params.quizId, q.auth.user))));
    r.put('/quizzes/:quizId', wrap(async (q, s) => s.json(await quiz.mutate(db, q.params.quizId, q.body, q.auth.user, 'update'))));
    r.post('/quizzes/:quizId/publish', wrap(async (q, s) => s.json(await quiz.mutate(db, q.params.quizId, null, q.auth.user, 'publish'))));
    r.delete('/quizzes/:quizId', wrap(async (q, s) => { await quiz.mutate(db, q.params.quizId, null, q.auth.user, 'delete'); s.status(204).end(); }));
    r.post('/quizzes/:quizId/attempts', wrap(async (q, s) => { const result = await quiz.start(db, q.params.quizId, q.auth.user); s.status(result.created ? 201 : 200).json(result.attempt); }));
    r.get('/quizzes/:quizId/attempts', wrap(async (q, s) => s.json(await quiz.history(db, q.params.quizId, q.auth.user, ...pagination(q.query)))));
    r.post('/submissions/:submissionId/submit', wrap(async (q, s) => s.json(await quiz.submit(db, q.params.submissionId, q.body, q.auth.user))));
    r.get('/submissions/:submissionId', wrap(async (q, s) => s.json(await quiz.getResult(db, q.params.submissionId, q.auth.user))));
    r.get('/me/courses', wrap(async (q, s) => s.json(await summary.myCourses(db, q.auth.user, ...pagination(q.query)))));
    r.get('/courses/:courseId/analytics', wrap(async (q, s) => s.json(await summary.analytics(db, q.params.courseId, q.auth.user, ...pagination(q.query)))));
    return r;
}
module.exports = { createQuizRouter };
