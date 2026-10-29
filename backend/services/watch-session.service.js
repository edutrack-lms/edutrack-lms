const { assertUuid, serviceError } = require('./course.service');
const { transaction } = require('./transaction');

function invalid() { return serviceError('INVALID_WATCH_SESSION', 'Dữ liệu phiên xem không hợp lệ.'); }
async function writeWatchSession(db, lessonId, sessionId, body, user, start = false) {
    if (user.role !== 'student') throw serviceError('FORBIDDEN', 'Chỉ student được ghi phiên xem.', 403);
    assertUuid(lessonId, 'lessonId');
    assertUuid(sessionId, 'sessionId');
    if (!start && (!body || typeof body !== 'object' || Array.isArray(body) ||
        !Number.isFinite(body.sessionWatchSeconds) || body.sessionWatchSeconds < 0 || body.sessionWatchSeconds > 1e9 ||
        !Number.isFinite(body.currentTime) || body.currentTime < 0 ||
        (body.ended !== undefined && typeof body.ended !== 'boolean'))) throw invalid();
    return transaction(db, async client => {
        const lesson = (await client.query(`SELECT l.type,c.id,c.status FROM lessons l
            JOIN modules m ON m.id=l.module_id JOIN courses c ON c.id=m.course_id
            WHERE l.id=$1 FOR SHARE OF c,m,l`, [lessonId])).rows[0];
        if (!lesson || lesson.status !== 'published') throw serviceError('NOT_FOUND', 'Không tìm thấy lesson.', 404);
        const enrollment = (await client.query(`SELECT status FROM enrollments
            WHERE student_id=$1 AND course_id=$2 FOR SHARE`, [user.id, lesson.id])).rows[0];
        if (!enrollment || !['active', 'completed'].includes(enrollment.status))
            throw serviceError('FORBIDDEN', 'Student chưa enroll hợp lệ.', 403);
        const video = (await client.query('SELECT id,duration,status FROM video_assets WHERE lesson_id=$1 FOR SHARE', [lessonId])).rows[0];
        if (lesson.type !== 'video' || !video || video.status !== 'ready') throw invalid();
        if (start) await client.query(`INSERT INTO watch_sessions(id,student_id,video_id,started_at,tracking_started_at,session_watch_seconds)
            VALUES($1,$2,$3,clock_timestamp() AT TIME ZONE 'UTC',clock_timestamp(),0) ON CONFLICT(id) DO NOTHING`,
            [sessionId, user.id, video.id]);
        const session = (await client.query(`SELECT student_id,video_id,session_watch_seconds,max_position,tracking_started_at,
            extract(epoch FROM clock_timestamp()-tracking_started_at)::float AS elapsed
            FROM watch_sessions WHERE id=$1 FOR UPDATE`, [sessionId])).rows[0];
        if (!session) throw serviceError('NOT_FOUND', 'Không tìm thấy phiên xem.', 404);
        if (session.student_id !== user.id || session.video_id !== video.id || !session.tracking_started_at)
            throw serviceError('WATCH_SESSION_CONFLICT', 'Phiên xem không thuộc học viên/video này.', 409);
        if (start) return { sessionId, sessionWatchSeconds: Number(session.session_watch_seconds), maxPosition: session.max_position };
        // Wall-clock playing time, not media position or playbackRate * elapsed.
        // A small tolerance covers request latency; this is telemetry, not proof
        // of attendance. Never silently coerce an impossible counter to zero.
        if (body.currentTime > video.duration || body.sessionWatchSeconds > session.elapsed + 2) throw invalid();
        const saved = (await client.query(`UPDATE watch_sessions SET
            session_watch_seconds=GREATEST(session_watch_seconds,$2),max_position=GREATEST(max_position,$3),
            ended_at=CASE WHEN $4 THEN COALESCE(ended_at,clock_timestamp() AT TIME ZONE 'UTC') ELSE ended_at END
            WHERE id=$1 RETURNING session_watch_seconds,max_position`,
            [sessionId, Math.floor(body.sessionWatchSeconds * 100) / 100, Math.floor(body.currentTime), body.ended === true])).rows[0];
        return { sessionId, sessionWatchSeconds: Number(saved.session_watch_seconds), maxPosition: saved.max_position };
    });
}
module.exports = { writeWatchSession };
