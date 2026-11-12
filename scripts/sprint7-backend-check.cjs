// Explicit private local-test configuration. Never falls back to backend/.env.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const root = path.resolve(__dirname, '..');

function validateTarget(connectionString) {
    const url = new URL(connectionString);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.search || url.hash ||
        !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
        !/^\/edutrack_s7_[a-z0-9_]+_test$/.test(url.pathname)) throw new Error('LOCAL_TEST_DATABASE_REQUIRED');
    return url.toString();
}
async function main() {
    const args = process.argv.slice(2), file = fs.realpathSync(args.shift());
    if (file.startsWith(root + path.sep) || !fs.statSync(file).isFile() || fs.statSync(file).mode & 0o077)
        throw new Error('PRIVATE_CONFIG_REQUIRED');
    if (args.some(a => !['--initialize-empty', '--regression'].includes(a))) throw new Error('INVALID_ARGUMENT');
    const url = validateTarget(JSON.parse(fs.readFileSync(file, 'utf8')).databaseUrl);
    const { Pool } = require(path.join(root, 'backend/node_modules/pg'));
    const db = new Pool({ connectionString: url, options: '-c search_path=public -c timezone=UTC', max: 1 });
    try {
        const identity = (await db.query('SELECT current_database() AS name')).rows[0].name;
        if (identity !== decodeURIComponent(new URL(url).pathname.slice(1))) throw new Error('DATABASE_IDENTITY_MISMATCH');
        const tables = (await db.query("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public'")).rows[0].n;
        if (args.includes('--initialize-empty')) {
            if (tables !== 0) throw new Error('INITIALIZE_REQUIRES_EMPTY_DATABASE');
            for (const name of fs.readdirSync(path.join(root, 'migrations')).filter(n => n.endsWith('.sql')).sort())
                await db.query(fs.readFileSync(path.join(root, 'migrations', name), 'utf8'));
        } else if (tables !== 16) throw new Error('APPLY_001_TO_006_ON_FRESH_TEST_DATABASE_FIRST');
    } finally { await db.end(); }
    const env = { ...process.env, DATABASE_TRANSPORT: 'tcp',
        JWT_ACCESS_SECRET: randomBytes(32).toString('hex'), JWT_REFRESH_SECRET: randomBytes(32).toString('hex') };
    for (const name of new Set([...Object.keys(env).filter(k => k.endsWith('DATABASE_URL')),
        'DATABASE_URL', 'S7_TEST_DATABASE_URL', 'QUIZ_TEST_DATABASE_URL', 'VIDEO_TEST_DATABASE_URL',
        'PROGRESS_TEST_DATABASE_URL', 'ANALYTICS_TEST_DATABASE_URL', 'OFFICIAL_TEST_DATABASE_URL'])) env[name] = url;
    const regression = args.includes('--regression');
    const command = regression ? [path.join(root, 'backend/node_modules/c8/bin/c8.js'), '--all',
        '--include=services/**/*.js', '--include=middleware/**/*.js', '--include=routes/**/*.js',
        '--check-coverage', '--lines', '60', process.execPath, '--test', ...fs.readdirSync(path.join(root, 'backend/tests'))
            .filter(n => n.endsWith('.test.js')).sort().map(n => 'tests/' + n)] :
        ['--test', 'tests/analytics-read.test.js', 'tests/advanced-analytics.integration.test.js', 'tests/risk-students.integration.test.js'];
    if (regression) env.CI = 'true';
    console.log(regression ? 'LOCAL_S7_BACKEND_REGRESSION; isolated test DB; credentials omitted.' : 'LOCAL_S7_BACKEND_TARGETED; technical fixtures, not independent official expected.');
    const result = spawnSync(process.execPath, command, { cwd: path.join(root, 'backend'), env, stdio: 'inherit' });
    process.exitCode = result.status === 0 ? 0 : 1;
}
if (require.main === module) main().catch(() => {
    console.error('S7_BACKEND_CHECK_FAILED; inspect private configuration and isolated test DB; no connection details printed.');
    process.exitCode = 1;
});
module.exports = { validateTarget };
