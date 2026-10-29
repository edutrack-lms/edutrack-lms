require('../config/load-env');
const { pool } = require('../config/db');
const { preflight } = require('./lib/analytics-db-preflight');
async function main() {
    try {
        const options = {};
        const args = process.argv.slice(2);
        for (let i = 0; i < args.length; i += 2) {
            if (!['--runtime-role', '--snapshot-role'].includes(args[i]) || !/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(args[i + 1] || ''))
                throw new Error('S6_INVALID_ARGUMENTS');
            options[args[i] === '--runtime-role' ? 'runtimeRole' : 'snapshotRole'] = args[i + 1];
        }
        const report = await preflight(pool, options);
        console.log(JSON.stringify(report, null, 2));
        if (report.status !== 'PASS') process.exitCode = 1;
    } catch (error) {
        // Raw driver errors can contain credentials, SQL, or user data.
        console.error(JSON.stringify({ status: 'FAIL', code:
            /^S6_[A-Z_]+/.exec(error.message || '')?.[0] || 'S6_PREFLIGHT_FAILED' }));
        process.exitCode = 1;
    } finally { await pool.end(); }
}
main();
