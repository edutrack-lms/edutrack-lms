const { assertUuid, serviceError } = require('./course.service');
const { transaction } = require('./transaction');
const { readAnalyticsSource } = require('./analytics-source.service');
const metricNames = ['totalStudents', 'submittedStudentQuizPairs', 'averageScore', 'passRate', 'completionRate', 'totalWatchTime'];

function dailyPeriod(day) {
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw serviceError('INVALID_PERIOD', 'Ngày phải có dạng YYYY-MM-DD.');
    const start = new Date(`${day}T00:00:00Z`);
    if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== day) throw serviceError('INVALID_PERIOD', 'Ngày không hợp lệ.');
    const end = new Date(start.getTime() + 86400000).toISOString().slice(0, 10);
    return { start: `${day}T00:00:00`, end: `${end}T00:00:00`, timezone: 'Asia/Ho_Chi_Minh' };
}
async function captureDailySnapshot(db, courseId, day) {
    assertUuid(courseId, 'courseId');
    const period = dailyPeriod(day);
    return transaction(db, async client => {
        const course = (await client.query('SELECT id FROM courses WHERE id=$1 FOR SHARE', [courseId])).rows[0];
        if (!course) throw serviceError('NOT_FOUND', 'Không tìm thấy khóa học.', 404);
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [`analytics:${courseId}:${day}`]);
        const read = () => client.query(`SELECT id,metric_type,metric_value,created_at FROM analytics_snapshots
            WHERE course_id=$1 AND period_start=$2::timestamp AND period_end=$3::timestamp ORDER BY metric_type`,
            [courseId, period.start, period.end]);
        const previous = (await read()).rows;
        if (previous.length) {
            if (previous.length !== metricNames.length || !metricNames.every(name => previous.some(row => row.metric_type === name)))
                throw serviceError('SNAPSHOT_CONFLICT', 'Kỳ đã có snapshot không khớp bộ metrics; cần kiểm tra dữ liệu cũ.', 409);
            return { courseId, period, created: false, items: previous };
        }
        const { metrics } = await readAnalyticsSource(client, courseId);
        // All six rows commit together. NULL means unknown, never synthesized 0.
        await client.query(`INSERT INTO analytics_snapshots(course_id,metric_type,metric_value,period_start,period_end,created_at)
            SELECT $1,name,value,$2::timestamp,$3::timestamp,statement_timestamp()
            FROM unnest($4::text[],$5::numeric[]) AS metric(name,value)`,
            [courseId, period.start, period.end, metricNames, metricNames.map(name => metrics[name])]);
        return { courseId, period, created: true, items: (await read()).rows };
    });
}
module.exports = { dailyPeriod, captureDailySnapshot };
