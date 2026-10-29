const { submissionPassedSql } = require('./quiz-grading.service');

// Internal, unpaginated source. Authorize at the HTTP boundary. A single SQL
// statement gives API/snapshot metrics one consistent PostgreSQL read view.
async function readAnalyticsSource(db, courseId) {
    const row = (await db.query(`WITH eligible AS (
        SELECT student_id FROM enrollments WHERE course_id=$1 AND status IN ('active','completed')
    ), required AS (
        SELECT l.id FROM lessons l JOIN modules m ON m.id=l.module_id WHERE m.course_id=$1 AND l.required
    ), best AS (
        SELECT s.student_id,s.quiz_id,max(s.score)::float AS score,bool_or(${submissionPassedSql}) AS passed
        FROM submissions s JOIN quizzes q ON q.id=s.quiz_id JOIN lessons l ON l.id=q.lesson_id
        JOIN modules m ON m.id=l.module_id JOIN eligible e ON e.student_id=s.student_id
        WHERE m.course_id=$1 AND s.status='submitted' GROUP BY s.student_id,s.quiz_id
    ) SELECT (SELECT count(*)::int FROM eligible) AS total,
        (SELECT count(*)::int FROM eligible e WHERE EXISTS(SELECT 1 FROM required)
          AND NOT EXISTS(SELECT 1 FROM required r WHERE NOT EXISTS(
            SELECT 1 FROM lesson_progress p WHERE p.student_id=e.student_id AND p.lesson_id=r.id AND p.completed))) AS completed,
        (SELECT jsonb_agg(best) FROM best) AS pairs,
        (SELECT sum(w.session_watch_seconds)::float FROM watch_sessions w
          JOIN video_assets v ON v.id=w.video_id JOIN lessons l ON l.id=v.lesson_id
          JOIN modules m ON m.id=l.module_id JOIN eligible e ON e.student_id=w.student_id
          WHERE m.course_id=$1) AS watch`, [courseId])).rows[0];
    const pairs = row.pairs || [];
    const byStudent = new Map();
    for (const pair of pairs) {
        if (!byStudent.has(pair.student_id)) byStudent.set(pair.student_id, []);
        byStudent.get(pair.student_id).push(pair);
    }
    return {
        metrics: { totalStudents: row.total, ...summarizePairs(pairs),
            completionRate: row.total ? Math.round(row.completed * 10000 / row.total) / 100 : null,
            totalWatchTime: row.watch },
        byStudent: new Map([...byStudent].map(([id, rows]) => [id, summarizePairs(rows)])),
    };
}
function summarizePairs(rows) {
    return { submittedStudentQuizPairs: rows.length,
        averageScore: rows.length ? Math.round(rows.reduce((n, row) => n + row.score, 0) / rows.length * 100) / 100 : null,
        passRate: rows.length ? Math.round(rows.filter(row => row.passed).length / rows.length * 10000) / 100 : null };
}
module.exports = { readAnalyticsSource };
