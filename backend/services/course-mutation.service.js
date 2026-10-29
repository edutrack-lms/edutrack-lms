const { transaction } = require('./transaction');
const { serviceError, updateCourse } = require('./course.service');
const { recordCourseAudit } = require('./audit.service');

async function updateCourseWithAudit(db, id, input, user) {
    return transaction(db, async client => {
        const row = (await client.query('SELECT instructor_id,status FROM courses WHERE id=$1 FOR UPDATE', [id])).rows[0];
        if (!row) throw serviceError('NOT_FOUND', 'Không tìm thấy khóa học.', 404);
        if (user.role !== 'admin' && !(user.role === 'instructor' && user.id === row.instructor_id))
            throw serviceError('FORBIDDEN', 'Không có quyền cập nhật.', 403);
        const result = await updateCourse(client, id, input);
        if (input.status !== undefined && input.status !== row.status)
            await recordCourseAudit(client, user.id, input.status === 'published' ? 'course.published' : 'course.unpublished', id);
        return result;
    });
}
module.exports = { updateCourseWithAudit };
