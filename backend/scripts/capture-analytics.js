require('../config/load-env');
const { pool } = require('../config/db');
const { captureDailySnapshot } = require('../services/analytics-snapshot.service');
async function main() {
    const [courseId, day] = process.argv.slice(2);
    try {
        const result = await captureDailySnapshot(pool, courseId, day);
        console.log(JSON.stringify(result));
    } catch (error) {
        // Never print raw driver errors/connection strings or arbitrary messages.
        console.error(JSON.stringify({ code: ['INVALID_UUID', 'INVALID_PERIOD', 'NOT_FOUND', 'SNAPSHOT_CONFLICT'].includes(error.code)
            ? error.code : 'SNAPSHOT_FAILED' }));
        process.exitCode = 1;
    } finally { await pool.end(); }
}
main();
