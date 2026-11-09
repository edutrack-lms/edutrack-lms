const { readCourse, assertScoredSubmissions, percentage } = require('./analytics-read.service');

const eligible = `eligible AS (SELECT student_id FROM enrollments
    WHERE course_id=$1 AND status IN ('active','completed'))`;
const quizzesInCourse = `course_quizzes AS (SELECT q.id,l.id AS lesson_id,l.title,
    m.order_index AS module_order,l.order_index AS lesson_order
    FROM quizzes q JOIN lessons l ON l.id=q.lesson_id AND l.type='quiz'
    JOIN modules m ON m.id=l.module_id WHERE m.course_id=$1)`;

async function overview(db, courseId, user, options) {
    return readCourse(db, courseId, user, async client => {
        await assertScoredSubmissions(client, courseId);
        const row = (await client.query(`WITH ${eligible}, ${quizzesInCourse},
        required AS (SELECT m.id,m.title,m.order_index,count(l.id)::int AS required_lessons
            FROM modules m LEFT JOIN lessons l ON l.module_id=m.id AND l.required
            WHERE m.course_id=$1 GROUP BY m.id),
        completed AS (SELECT l.module_id,p.student_id,count(*)::int AS done
            FROM lesson_progress p JOIN eligible e ON e.student_id=p.student_id
            JOIN lessons l ON l.id=p.lesson_id AND l.required JOIN modules m ON m.id=l.module_id
            WHERE m.course_id=$1 AND p.completed GROUP BY l.module_id,p.student_id),
        module_counts AS (SELECT r.*,count(c.student_id)::int AS done
            FROM required r LEFT JOIN completed c ON c.module_id=r.id
              AND c.done=r.required_lessons AND r.required_lessons>0 GROUP BY r.id,r.title,r.order_index,r.required_lessons),
        best AS (SELECT s.student_id,s.quiz_id,max(s.score) AS score FROM submissions s
            JOIN course_quizzes q ON q.id=s.quiz_id JOIN eligible e ON e.student_id=s.student_id
            WHERE s.status='submitted' GROUP BY s.student_id,s.quiz_id),
        histogram AS (SELECT b.n,count(best.score)::int AS count FROM generate_series(0,4) b(n)
            LEFT JOIN best ON LEAST(floor(best.score/20)::int,4)=b.n GROUP BY b.n)
        SELECT (SELECT count(*)::int FROM eligible) AS eligible_students,
          COALESCE((SELECT jsonb_agg(jsonb_build_object('moduleId',id,'title',title,'orderIndex',order_index,
            'requiredLessons',required_lessons,'completedStudents',done,
            'eligibleStudents',(SELECT count(*)::int FROM eligible),
            'completionRate',CASE WHEN required_lessons=0 THEN NULL ELSE
                round(done::numeric*100/NULLIF((SELECT count(*) FROM eligible),0),2) END)
            ORDER BY order_index,id) FROM module_counts),'[]'::jsonb) AS modules,
          (SELECT count(*)::int FROM best) AS sample_count,
          (SELECT jsonb_agg(jsonb_build_object('key',(n*20)::text||'_'||((n+1)*20)::text,
            'lower',n*20,'upper',(n+1)*20,'upperInclusive',n=4,'count',count) ORDER BY n) FROM histogram) AS bins`, [courseId])).rows[0];
        return { eligibleStudents: row.eligible_students, modules: row.modules,
            scoreHistogram: { basis: 'BEST_STORED_STUDENT_QUIZ_PAIR', sampleCount: row.sample_count, bins: row.bins } };
    }, options);
}

async function videos(db, courseId, user, { page = 1, limit = 20, ...options } = {}) {
    return readCourse(db, courseId, user, async client => {
        const row = (await client.query(`WITH ${eligible},
        all_videos AS (SELECT v.id,v.lesson_id,l.title,v.duration,m.order_index AS module_order,l.order_index AS lesson_order
            FROM video_assets v JOIN lessons l ON l.id=v.lesson_id AND l.type='video'
            JOIN modules m ON m.id=l.module_id WHERE m.course_id=$1 AND v.status='ready' AND v.duration>0),
        selected AS (SELECT * FROM all_videos ORDER BY module_order,lesson_order,lesson_id,id LIMIT $2 OFFSET $3),
        sessions AS (SELECT w.*,v.duration,
            (w.tracking_started_at IS NOT NULL AND w.session_watch_seconds>0
              AND w.max_position BETWEEN 0 AND v.duration) IS TRUE AS position_sample
            FROM watch_sessions w JOIN selected v ON v.id=w.video_id JOIN eligible e ON e.student_id=w.student_id),
        stats AS (SELECT video_id,
            sum(session_watch_seconds) FILTER (WHERE session_watch_seconds BETWEEN 0 AND 1000000000) AS watch,
            count(*) FILTER(WHERE position_sample)::int AS samples,
            count(*) FILTER(WHERE NOT position_sample)::int AS excluded,
            count(*) FILTER(WHERE position_sample AND max_position::numeric*10>=duration::numeric*9)::int AS completed
            FROM sessions GROUP BY video_id),
        position_counts AS (SELECT video_id,LEAST(floor(max_position::numeric*10/duration)::int,9) AS bin,count(*)::int AS count
            FROM sessions WHERE position_sample GROUP BY video_id,bin),
        positions AS (SELECT v.id,jsonb_agg(jsonb_build_object('key',(b.n*10)::text||'_'||((b.n+1)*10)::text,
            'lowerPercent',b.n*10,'upperPercent',(b.n+1)*10,'upperInclusive',b.n=9,'count',COALESCE(c.count,0)) ORDER BY b.n) AS bins
            FROM selected v CROSS JOIN generate_series(0,9) b(n)
            LEFT JOIN position_counts c ON c.video_id=v.id AND c.bin=b.n GROUP BY v.id)
        SELECT (SELECT count(*)::int FROM all_videos) AS total,
          COALESCE((SELECT jsonb_agg(jsonb_build_object('videoId',v.id,'lessonId',v.lesson_id,'title',v.title,'duration',v.duration,
            'totalWatchTime',s.watch,'positionSampleSessions',COALESCE(s.samples,0),'excludedPositionSessions',COALESCE(s.excluded,0),
            'completionSessions',COALESCE(s.completed,0),'positionBins',p.bins) ORDER BY v.module_order,v.lesson_order,v.lesson_id,v.id)
            FROM selected v LEFT JOIN stats s ON s.video_id=v.id JOIN positions p ON p.id=v.id),'[]'::jsonb) AS items`,
        [courseId, limit, (page - 1) * limit])).rows[0];
        const items = row.items.map(item => {
            let proxy = null;
            for (const bin of item.positionBins.slice(0, 9))
                if (bin.count > (proxy?.count || 0)) proxy = bin;
            return { ...item, videoCompletionRate: percentage(item.completionSessions, item.positionSampleSessions),
                dropOffProxy: proxy ? { method: 'MAX_POSITION_SESSION_PROXY', binKey: proxy.key, count: proxy.count,
                    shareOfSample: percentage(proxy.count, item.positionSampleSessions) } : null };
        });
        return { items, page, limit, total: row.total };
    }, options);
}

async function quizzes(db, courseId, user, { page = 1, limit = 20, ...options } = {}) {
    return readCourse(db, courseId, user, async client => {
        await assertScoredSubmissions(client, courseId);
        const row = (await client.query(`WITH ${eligible}, ${quizzesInCourse},
        selected AS (SELECT * FROM course_quizzes ORDER BY module_order,lesson_order,lesson_id,id LIMIT $2 OFFSET $3),
        attempts AS (SELECT s.* FROM submissions s JOIN selected q ON q.id=s.quiz_id JOIN eligible e ON e.student_id=s.student_id),
        submitted AS (SELECT * FROM attempts WHERE status='submitted'),
        weights AS (SELECT q.quiz_id,sum(q.points)::numeric AS total FROM questions q JOIN selected s ON s.id=q.quiz_id GROUP BY q.quiz_id),
        awarded AS (SELECT a.submission_id,sum(a.awarded_points) AS earned FROM answers a JOIN submitted s ON s.id=a.submission_id GROUP BY a.submission_id),
        best AS (SELECT s.student_id,s.quiz_id,max(s.score) AS score,
            bool_or(COALESCE(w.total>0 AND COALESCE(a.earned,0)*100>=w.total*60,false)) AS passed
            FROM submitted s LEFT JOIN weights w ON w.quiz_id=s.quiz_id LEFT JOIN awarded a ON a.submission_id=s.id
            GROUP BY s.student_id,s.quiz_id),
        score_stats AS (SELECT quiz_id,round(avg(score),2) AS average,
            round(count(*) FILTER(WHERE passed)::numeric*100/NULLIF(count(*),0),2) AS pass_rate FROM best GROUP BY quiz_id),
        attempt_stats AS (SELECT quiz_id,count(DISTINCT student_id)::int AS attempted,
            count(DISTINCT student_id) FILTER(WHERE status='submitted')::int AS submitted_students,
            count(*) FILTER(WHERE status='submitted')::int AS submitted_attempts FROM attempts GROUP BY quiz_id),
        question_stats AS (SELECT q.quiz_id,q.id,q.order_index,count(s.id)::int AS submitted_attempts,
            count(*) FILTER(WHERE a.awarded_points=q.points)::int AS correct
            FROM questions q JOIN submitted s ON s.quiz_id=q.quiz_id
            LEFT JOIN answers a ON a.submission_id=s.id AND a.question_id=q.id
            WHERE q.points>0 GROUP BY q.quiz_id,q.id,q.order_index),
        hardest AS (SELECT DISTINCT ON (quiz_id) quiz_id,jsonb_build_object('questionId',id,'orderIndex',order_index,
            'correctAttempts',correct,'submittedAttempts',submitted_attempts,
            'successRate',round(correct::numeric*100/NULLIF(submitted_attempts,0),2)) AS question
            FROM question_stats ORDER BY quiz_id,correct,order_index,id)
        SELECT (SELECT count(*)::int FROM course_quizzes) AS total,
          COALESCE((SELECT jsonb_agg(jsonb_build_object('quizId',q.id,'lessonId',q.lesson_id,'title',q.title,
            'eligibleStudents',(SELECT count(*)::int FROM eligible),'attemptedStudents',COALESCE(a.attempted,0),
            'submittedStudents',COALESCE(a.submitted_students,0),'submittedAttempts',COALESCE(a.submitted_attempts,0),
            'averageScore',s.average,'passRate',s.pass_rate,
            'attemptRate',round(COALESCE(a.attempted,0)::numeric*100/NULLIF((SELECT count(*) FROM eligible),0),2),
            'hardestQuestion',h.question) ORDER BY q.module_order,q.lesson_order,q.lesson_id,q.id)
            FROM selected q LEFT JOIN attempt_stats a ON a.quiz_id=q.id LEFT JOIN score_stats s ON s.quiz_id=q.id
            LEFT JOIN hardest h ON h.quiz_id=q.id),'[]'::jsonb) AS items`, [courseId, limit, (page - 1) * limit])).rows[0];
        return { items: row.items, page, limit, total: row.total };
    }, options);
}

module.exports = { overview, videos, quizzes };
