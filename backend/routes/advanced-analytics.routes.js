const express = require('express');
const { createAuthMiddleware } = require('../middleware/auth.middleware');
const { requireRoles } = require('../middleware/rbac.middleware');
const { findUserById } = require('../services/user.service');
const { serviceError } = require('../services/course.service');
const advanced = require('../services/advanced-analytics.service');
const { riskStudents } = require('../services/risk-students.service');

function parseQuery(query, { overview = false, risk = false } = {}) {
    const allowed = overview ? [] : ['page', 'limit', ...(risk ? ['riskLevel'] : [])];
    if (Object.keys(query).some(key => !allowed.includes(key)))
        throw serviceError('INVALID_REQUEST', 'Tham số truy vấn không được hỗ trợ.');
    const integer = (value, fallback) => value === undefined ? fallback :
        typeof value === 'string' && /^[0-9]+$/.test(value) ? Number(value) : NaN;
    const page = integer(query.page, 1), limit = integer(query.limit, 20);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100 ||
        !Number.isSafeInteger((page - 1) * limit))
        throw serviceError('INVALID_REQUEST', 'page/limit không hợp lệ.');
    const result = overview ? {} : { page, limit };
    if (risk) {
        const level = query.riskLevel === undefined ? 'ALL' : query.riskLevel;
        if (typeof level !== 'string' || !['ALL', 'HIGH_RISK', 'MODERATE_RISK', 'ON_TRACK'].includes(level))
            throw serviceError('INVALID_REQUEST', 'riskLevel không hợp lệ.');
        result.riskLevel = level;
    }
    return result;
}

function createAdvancedAnalyticsRouter({ db, tokenService, advancedAnalytics = {} }) {
    const router = express.Router();
    const authenticate = createAuthMiddleware({ db, tokenService, findUserById });
    for (const name of ['overview', 'videos', 'quizzes']) {
        router.get(`/:courseId/analytics/${name}`, authenticate, requireRoles('instructor', 'admin'), async (req, res, next) => {
            try {
                const query = parseQuery(req.query, { overview: name === 'overview' });
                res.set('Cache-Control', 'no-store');
                res.json(await advanced[name](db, req.params.courseId, req.auth.user, { ...query, ...advancedAnalytics }));
            } catch (error) { next(error); }
        });
    }
    router.get('/:courseId/risk-students', authenticate, requireRoles('instructor', 'admin'), async (req, res, next) => {
        try {
            const query = parseQuery(req.query, { risk: true });
            res.set('Cache-Control', 'no-store');
            res.json(await riskStudents(db, req.params.courseId, req.auth.user, { ...query, ...advancedAnalytics }));
        } catch (error) { next(error); }
    });
    return router;
}

module.exports = { createAdvancedAnalyticsRouter, parseQuery };
