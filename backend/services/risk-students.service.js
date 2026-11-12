const { readCourse, assertScoredSubmissions } = require('./analytics-read.service');

async function riskStudents(db, courseId, user, { page = 1, limit = 20, riskLevel = 'ALL', ...options } = {}) {
    return readCourse(db, courseId, user, async (client, generatedAt) => {
        await assertScoredSubmissions(client, courseId, ['active']);
        const row = (await client.query(`WITH active AS (
            SELECT e.student_id,u.name,e.enrolled_at AT TIME ZONE 'UTC' AS enrolled_at
            FROM enrollments e JOIN users u ON u.id=e.student_id WHERE e.course_id=$1 AND e.status='active'),
        content AS (SELECT l.id,l.type,l.required FROM lessons l JOIN modules m ON m.id=l.module_id WHERE m.course_id=$1),
        progress AS (SELECT p.student_id,
            max(p.updated_at AT TIME ZONE 'UTC') FILTER(WHERE l.type='video') AS last_activity,
            count(*) FILTER(WHERE l.required AND p.completed)::int AS completed
            FROM lesson_progress p JOIN content l ON l.id=p.lesson_id JOIN active a ON a.student_id=p.student_id GROUP BY p.student_id),
        best AS (SELECT s.student_id,s.quiz_id,max(s.score) AS score FROM submissions s
            JOIN active a ON a.student_id=s.student_id JOIN quizzes q ON q.id=s.quiz_id
            JOIN content l ON l.id=q.lesson_id AND l.type='quiz' WHERE s.status='submitted' GROUP BY s.student_id,s.quiz_id),
        scores AS (SELECT student_id,avg(score) AS average,count(*)::int AS quizzes FROM best GROUP BY student_id),
        metrics AS (SELECT a.*,COALESCE(p.last_activity,a.enrolled_at) AS activity,
            COALESCE(p.completed,0) AS completed,(SELECT count(*)::int FROM content WHERE required) AS required,
            s.average,COALESCE(s.quizzes,0) AS quizzes FROM active a
            LEFT JOIN progress p ON p.student_id=a.student_id LEFT JOIN scores s ON s.student_id=a.student_id),
        flags AS (SELECT *,enrolled_at >= $2::timestamptz-interval '168 hours' AS grace,
            activity < $2::timestamptz-interval '168 hours' AS inactive,(average<50) IS TRUE AS low_score FROM metrics),
        classified AS (SELECT *,CASE WHEN grace THEN 'ON_TRACK' WHEN inactive AND low_score THEN 'HIGH_RISK'
            WHEN inactive OR low_score THEN 'MODERATE_RISK' ELSE 'ON_TRACK' END AS level FROM flags),
        filtered AS (SELECT * FROM classified WHERE $3='ALL' OR level=$3),
        selected AS (SELECT * FROM filtered ORDER BY CASE level WHEN 'HIGH_RISK' THEN 0 WHEN 'MODERATE_RISK' THEN 1 ELSE 2 END,
            activity,student_id LIMIT $4 OFFSET $5)
        SELECT jsonb_build_object('activeStudents',count(*)::int,'highRisk',count(*) FILTER(WHERE level='HIGH_RISK')::int,
            'moderateRisk',count(*) FILTER(WHERE level='MODERATE_RISK')::int,'onTrack',count(*) FILTER(WHERE level='ON_TRACK')::int) AS summary,
          (SELECT count(*)::int FROM filtered) AS total,
          COALESCE((SELECT jsonb_agg(jsonb_build_object('studentId',student_id,'name',name,
            'enrolledAt',to_char(enrolled_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
            'riskLevel',level,'reasons',
                (CASE WHEN grace THEN '["NEW_ENROLLMENT_GRACE_PERIOD"]'::jsonb ELSE
                    (CASE WHEN inactive THEN '["NO_VIDEO_PROGRESS_OVER_7_DAYS"]'::jsonb ELSE '[]'::jsonb END) ||
                    (CASE WHEN low_score THEN '["AVERAGE_QUIZ_SCORE_BELOW_50"]'::jsonb ELSE '[]'::jsonb END) END) ||
                (CASE WHEN quizzes=0 THEN '["NO_QUIZ_SUBMISSION"]'::jsonb ELSE '[]'::jsonb END),
            'metrics',jsonb_build_object(
                'lastActivityAt',to_char(activity AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
                'daysInactive',round(greatest(0,extract(epoch FROM $2::timestamptz-activity))/86400,2),
                'averageQuizScore',round(average,2),'submittedQuizCount',quizzes,
                'courseProgress',jsonb_build_object('requiredLessons',required,'completedLessons',completed,
                    'percent',CASE WHEN required=0 THEN 0 ELSE round(completed::numeric*100/required,2) END,
                    'completed',required>0 AND completed=required)))
            ORDER BY CASE level WHEN 'HIGH_RISK' THEN 0 WHEN 'MODERATE_RISK' THEN 1 ELSE 2 END,activity,student_id)
            FROM selected),'[]'::jsonb) AS items FROM classified`,
        [courseId, generatedAt, riskLevel, limit, (page - 1) * limit])).rows[0];
        return { summary: row.summary, items: row.items, page, limit, total: row.total };
    }, options);
}

module.exports = { riskStudents };
