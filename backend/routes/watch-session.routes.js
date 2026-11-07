const express = require('express');
const { createAuthMiddleware } = require('../middleware/auth.middleware');
const { findUserById } = require('../services/user.service');
const { writeWatchSession } = require('../services/watch-session.service');
function createWatchSessionRouter({ db, tokenService }) {
    const router = express.Router();
    const auth = createAuthMiddleware({ db, tokenService, findUserById });
    router.post('/:lessonId/watch-sessions', auth, async (req, res, next) => {
        try { res.json(await writeWatchSession(db, req.params.lessonId, req.body?.sessionId, null, req.auth.user, true)); }
        catch (error) { next(error); }
    });
    router.put('/:lessonId/watch-sessions/:sessionId', auth, async (req, res, next) => {
        try { res.json(await writeWatchSession(db, req.params.lessonId, req.params.sessionId, req.body, req.auth.user)); }
        catch (error) { next(error); }
    });
    return router;
}
module.exports = { createWatchSessionRouter };
