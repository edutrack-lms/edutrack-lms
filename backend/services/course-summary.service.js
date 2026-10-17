const { assertUuid, serviceError } = require('./course.service');
const { submissionPassedSql } = require('./quiz-grading.service');
async function summary(db, courseId, studentId) {
    const row = (await db.query(`SELECT count(*)::int AS total,
    count(*) FILTER (WHERE p.completed)::int AS done
    FROM lessons l JOIN modules m ON m.id=l.module_id
    LEFT JOIN lesson_progress p ON p.lesson_id=l.id AND p.student_id=$2
    WHERE m.course_id=$1 AND l.required`, [courseId, studentId])).rows[0];
    return { requiredLessons: row.total, completedLessons: row.done,
        percent: row.total ? Math.round(row.done * 10000 / row.total) / 100 : 0,
        completed: row.total > 0 && row.done === row.total };
}
// Called inside the same write transaction and enrollment lock as lesson completion.
async function syncEnrollment(db, courseId, studentId) {
    const result = await summary(db, courseId, studentId);
    if (result.completed)
        await db.query(`UPDATE enrollments SET status='completed',
    completed_at=COALESCE(completed_at,clock_timestamp())
    WHERE course_id=$1 AND student_id=$2 AND status IN ('active','completed')`, [courseId, studentId]);
    return result;
}
async function myCourses(db, user, page, limit) {
    if (user.role !== 'student')
        throw serviceError('FORBIDDEN', 'Chỉ student được xem My Courses.', 403);
    const params = [user.id, limit, (page - 1) * limit];
    const total = (await db.query(`SELECT count(*)::int AS total FROM enrollments e JOIN courses c ON c.id=e.course_id
    WHERE e.student_id=$1 AND e.status IN ('active','completed') AND c.status='published'`, [user.id])).rows[0].total;
    const rows = (await db.query(`SELECT c.id,c.title,e.status FROM enrollments e JOIN courses c ON c.id=e.course_id
    WHERE e.student_id=$1 AND e.status IN ('active','completed') AND c.status='published'
    ORDER BY e.enrolled_at DESC,c.id LIMIT $2 OFFSET $3`, params)).rows;
    const items = [];
    for (const row of rows) {
        const latest = (await db.query(`SELECT s.id,s.quiz_id,s.score,s.submitted_at FROM submissions s
      JOIN quizzes q ON q.id=s.quiz_id JOIN lessons l ON l.id=q.lesson_id JOIN modules m ON m.id=l.module_id
      WHERE m.course_id=$1 AND s.student_id=$2 AND s.status='submitted'
      ORDER BY s.submitted_at DESC,s.id DESC LIMIT 1`, [row.id, user.id])).rows[0];
        items.push({ id: row.id, title: row.title, enrollmentStatus: row.status, courseProgress: await summary(db, row.id, user.id),
            latestQuizResult: latest ? { submissionId: latest.id, quizId: latest.quiz_id, score: Number(latest.score), submittedAt: latest.submitted_at } : null });
    }
    return { items, page, limit, total };
}
async function analytics(db, courseId, user, page, limit) {
    assertUuid(courseId, 'courseId');
    const course = (await db.query('SELECT instructor_id FROM courses WHERE id=$1', [courseId])).rows[0];
    if (!course)
        throw serviceError('NOT_FOUND', 'Không tìm thấy khóa học.', 404);
    if (user.role !== 'admin' && !(user.role === 'instructor' && user.id === course.instructor_id))
        throw serviceError('FORBIDDEN', 'Bạn không có quyền xem thống kê lớp.', 403);
    const total = (await db.query(`SELECT count(*)::int AS total FROM enrollments WHERE course_id=$1 AND status IN ('active','completed')`, [courseId])).rows[0].total;
    const students = (await db.query(`SELECT u.id,u.name FROM enrollments e JOIN users u ON u.id=e.student_id
    WHERE e.course_id=$1 AND e.status IN ('active','completed') ORDER BY u.name,u.id LIMIT $2 OFFSET $3`, [courseId, limit, (page - 1) * limit])).rows;
    const best = (await db.query(`SELECT s.student_id,s.quiz_id,max(s.score)::float AS score,
    bool_or(${submissionPassedSql}) AS passed
    FROM submissions s JOIN quizzes q ON q.id=s.quiz_id JOIN lessons l ON l.id=q.lesson_id
    JOIN modules m ON m.id=l.module_id JOIN enrollments e ON e.student_id=s.student_id AND e.course_id=m.course_id
    WHERE m.course_id=$1 AND s.status='submitted' AND e.status IN ('active','completed')
    GROUP BY s.student_id,s.quiz_id`, [courseId])).rows;
    const metrics = (rows) => ({ submittedStudentQuizPairs: rows.length,
        averageScore: rows.length ? Math.round(rows.reduce((n, r) => n + r.score, 0) / rows.length * 100) / 100 : null,
        passRate: rows.length ? Math.round(rows.filter(r => r.passed).length / rows.length * 10000) / 100 : null });
    const items = [];
    for (const s of students)
        items.push({ studentId: s.id, name: s.name, courseProgress: await summary(db, courseId, s.id), ...metrics(best.filter(r => r.student_id === s.id)) });
    return { courseId, totalStudents: total, ...metrics(best), items, page, limit, total };
}
module.exports = { summary, syncEnrollment, myCourses, analytics };
