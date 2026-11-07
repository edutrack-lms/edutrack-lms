// Local-only launcher: all DB variables are replaced before loading any product
// module. The owner configuration must live outside the repository, mode 0600.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const root = path.resolve(__dirname, '../../..');

async function main() {
    const [mode, configFile] = process.argv.slice(2);
    if (!['prepare', 'backend', 'build', 'lint', 'browser'].includes(mode) || !configFile || !path.isAbsolute(configFile))
        throw new Error('Usage: node tests/sprint6/official/run-local.cjs <prepare|backend|build|lint|browser> /absolute/private-db.json');
    const configPath = fs.realpathSync(configFile), privateDir = path.dirname(configPath);
    if (privateDir === root || privateDir.startsWith(root + path.sep) || (fs.statSync(configPath).mode & 0o077))
        throw new Error('Use a private configuration outside Git with mode 0600.');
    const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    if (!['127.0.0.1', 'localhost'].includes(cfg.host) || !Number.isInteger(cfg.port) || cfg.port < 1 || cfg.port > 65535 ||
        !/^(?:edutrack_s6_quan_\d{8}|[a-z0-9_]*(?:test|qa)[a-z0-9_]*)$/.test(cfg.database) || !cfg.user || !cfg.password)
        throw new Error('Only an explicitly named loopback test database is allowed.');
    const target = new URL(`postgresql://${cfg.host}:${cfg.port}/${cfg.database}`);
    target.username = cfg.user; target.password = cfg.password;
    const env = { ...process.env, NODE_ENV: 'test', DATABASE_TRANSPORT: 'tcp', S6_PRIVATE_DIR: privateDir, VITE_API_URL: '/api/v1',
        JWT_ACCESS_SECRET: randomBytes(32).toString('hex'), JWT_REFRESH_SECRET: randomBytes(32).toString('hex') };
    for (const key of ['DATABASE_URL', 'TEST_DATABASE_URL', 'QUIZ_TEST_DATABASE_URL', 'ANALYTICS_TEST_DATABASE_URL', 'OFFICIAL_TEST_DATABASE_URL', 'VIDEO_TEST_DATABASE_URL', 'PROGRESS_TEST_DATABASE_URL']) env[key] = target.toString();
    delete env.CI; delete env.GITHUB_ACTIONS;
    if (mode === 'prepare') {
        const { Pool } = require(path.join(root, 'backend/node_modules/pg'));
        const db = new Pool({ connectionString: target.toString() }), client = await db.connect();
        try {
            for (const name of fs.readdirSync(path.join(root, 'migrations')).filter(n => n.endsWith('.sql')).sort())
                await client.query(fs.readFileSync(path.join(root, 'migrations', name), 'utf8'));
            await client.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC');
            console.log('Dedicated test DB prepared with migrations 001-006.');
        } finally { client.release(); await db.end(); }
        return;
    }
    if (mode === 'browser' && !env.S6_EVIDENCE_DIR) throw new Error('S6_EVIDENCE_DIR must explicitly select a new evidence directory.');
    const command = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const args = { backend: ['run', 'coverage'], build: ['run', 'build'], lint: ['run', 'lint'], browser: ['exec', '--', 'playwright', 'test', '--config=sprint6/official/playwright.config.js'] }[mode];
    const cwd = path.join(root, mode === 'backend' ? 'backend' : mode === 'browser' ? 'tests' : 'frontend');
    const result = spawnSync(command, args, { cwd, env, stdio: 'inherit', shell: false });
    if (result.error) throw new Error('Could not start QA command.');
    process.exitCode = result.status ?? 1;
}
main().catch(() => { console.error('QA launcher failed: check the mode, private configuration, local test DB and dependencies. No private configuration is printed.'); process.exitCode = 1; });
