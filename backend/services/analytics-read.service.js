const { assertUuid, serviceError } = require('./course.service');

// Every query in a response uses the same client, snapshot and server instant.
// Authorize before checking the feature flag or reading student aggregates.
async function readCourse(db, courseId, user, action, {
    enabled = process.env.ADVANCED_ANALYTICS_ENABLED !== 'false', clock = () => new Date(),
} = {}) {
    assertUuid(courseId, 'courseId');
    if (!['instructor', 'admin'].includes(user.role))
        throw serviceError('FORBIDDEN', 'Bạn không có quyền xem thống kê lớp.', 403);
    let client, began = false, releaseError;
    try {
        client = await db.connect();
        await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        began = true;
        const course = (await client.query('SELECT instructor_id FROM courses WHERE id=$1', [courseId])).rows[0];
        if (!course) throw serviceError('NOT_FOUND', 'Không tìm thấy khóa học.', 404);
        if (user.role !== 'admin' && course.instructor_id !== user.id)
            throw serviceError('FORBIDDEN', 'Bạn không có quyền xem thống kê lớp.', 403);
        if (!enabled) throw serviceError('ADVANCED_ANALYTICS_DISABLED', 'Tính năng phân tích nâng cao đang tạm tắt.', 503);
        const generatedAt = clock().toISOString();
        const result = await action(client, generatedAt);
        await client.query('COMMIT');
        return { courseId, generatedAt, ...result };
    } catch (error) {
        if (began) try { await client.query('ROLLBACK'); } catch (failure) { releaseError = failure; }
        // Driver errors may contain SQLSTATE, relation names or connection details.
        if (['FORBIDDEN', 'NOT_FOUND', 'ADVANCED_ANALYTICS_DISABLED'].includes(error.code) &&
            [403, 404, 503].includes(error.status)) throw error;
        throw serviceError('INTERNAL_ERROR', 'Đã xảy ra lỗi máy chủ.', 500);
    } finally { if (client) client.release(releaseError); }
}

async function assertScoredSubmissions(client, courseId, statuses = ['active', 'completed']) {
    const { invalid } = (await client.query(`SELECT EXISTS (
        SELECT 1 FROM submissions s JOIN quizzes q ON q.id=s.quiz_id
        JOIN lessons l ON l.id=q.lesson_id AND l.type='quiz' JOIN modules m ON m.id=l.module_id
        JOIN enrollments e ON e.course_id=m.course_id AND e.student_id=s.student_id
        WHERE m.course_id=$1 AND e.status=ANY($2::enrollment_status[])
          AND s.status='submitted' AND s.score IS NULL) AS invalid`, [courseId, statuses])).rows[0];
    if (invalid) throw serviceError('INTERNAL_ERROR', 'Đã xảy ra lỗi máy chủ.', 500);
}

// Integer counts, rounded half-up without binary floating-point threshold drift.
function percentage(numerator, denominator) {
    if (!denominator) return null;
    return Number((BigInt(numerator) * 10000n + BigInt(denominator) / 2n) / BigInt(denominator)) / 100;
}

module.exports = { readCourse, assertScoredSubmissions, percentage };
