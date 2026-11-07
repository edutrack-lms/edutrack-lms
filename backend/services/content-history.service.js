const { transaction } = require('./transaction');
const { assertUuid, serviceError } = require('./course.service');
const { recordCourseAudit } = require('./audit.service');
const tables = { course: 'courses', module: 'modules', lesson: 'lessons' };
async function deleteContent(db, kind, id, user) {
    assertUuid(id, `${kind}Id`);
    return transaction(db, async (c) => {
        const joins = kind === 'course' ? 'courses c' : kind === 'module' ? 'modules m JOIN courses c ON c.id=m.course_id' : 'lessons l JOIN modules m ON m.id=l.module_id JOIN courses c ON c.id=m.course_id';
        const alias = { course: 'c', module: 'm', lesson: 'l' }[kind];
        const row = (await c.query(`SELECT c.id,c.instructor_id FROM ${joins} WHERE ${alias}.id=$1 FOR UPDATE OF c`, [id])).rows[0];
        if (!row)
            throw serviceError('NOT_FOUND', 'Không tìm thấy nội dung.', 404);
        if (user.role !== 'admin' && !(user.role === 'instructor' && user.id === row.instructor_id))
            throw serviceError('FORBIDDEN', 'Không có quyền xóa.', 403);
        const condition = { course: 'm.course_id', module: 'm.id', lesson: 'l.id' }[kind];
        const exists = (await c.query(`SELECT 1 FROM submissions s JOIN quizzes q ON q.id=s.quiz_id
      JOIN lessons l ON l.id=q.lesson_id JOIN modules m ON m.id=l.module_id WHERE ${condition}=$1 LIMIT 1`, [id])).rows.length;
        if (exists)
            throw serviceError('QUIZ_LOCKED', 'Không được xóa lịch sử bài làm.', 409);
        await c.query(`DELETE FROM ${tables[kind]} WHERE id=$1`, [id]);
        if (kind === 'course') await recordCourseAudit(c, user.id, 'course.deleted', id);
    });
}
module.exports = { deleteContent };
