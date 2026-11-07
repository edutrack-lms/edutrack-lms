// Opt-in QA harness, loopback only. Never imported by the product server.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../../..');
const express = require(path.join(root, 'backend/node_modules/express'));
const { openOfficialEnvironment, createOfficialInputs, verifyBaseline, verifyAfterActivity } = require(path.join(root, 'backend/tests/helpers/official-analytics'));

async function main() {
    if (!process.env.S6_PRIVATE_DIR || !process.env.OFFICIAL_TEST_DATABASE_URL) throw new Error('Explicit private test configuration required.');
    const privateDir = path.resolve(process.env.S6_PRIVATE_DIR);
    if (privateDir === root || privateDir.startsWith(root + path.sep)) throw new Error('Private test tokens must be stored outside the repository.');
    fs.mkdirSync(privateDir, { recursive: true, mode: 0o700 });
    const env = await openOfficialEnvironment(process.env.OFFICIAL_TEST_DATABASE_URL);
    let server;
    const stop = async () => {
        if (server) await new Promise(resolve => server.close(resolve));
        await env.close();
    };
    try {
        const fixture = await createOfficialInputs(env), baseline = {}, activity = {};
        for (const key of Object.keys(fixture.cases)) baseline[key] = await verifyBaseline(env, fixture, key);
        const productPaths = ['backend/services', 'backend/routes', 'backend/middleware', 'backend/index.js', 'frontend/src', 'migrations'];
        const productDiff = execFileSync('git', ['diff', '--name-only', '01a3c63f35b0c4ca36d8214911a712592a663925', '--', ...productPaths], { cwd: root, encoding: 'utf8' }).trim();
        const provenance = {
            testedCheckout: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
            productReference: '01a3c63f35b0c4ca36d8214911a712592a663925', productDiff: productDiff ? productDiff.split('\n') : [],
            expectedSource: '#146 head 85dba684f308eae3acbe0ee1c2567282e56b1f1d / docs/analytics-metrics-spec.md',
            executor: 'Quân tiếp nhận QA từ Tài', node: process.version,
            qaSourceHashes: Object.fromEntries(['backend/tests/helpers/official-analytics.js', 'backend/tests/analytics-official-datasets.integration.test.js', 'tests/sprint6/official/server.cjs', 'tests/sprint6/official/official.spec.js', 'tests/sprint6/official/playwright.config.js'].map(name => [name, createHash('sha256').update(fs.readFileSync(path.join(root, name))).digest('hex')])),
            postgres: (await env.owner.query('SHOW server_version')).rows[0].server_version,
            permissions: env.permissions,
            inputKind: 'Quiz definitions/start/submit via real API; video Progress and baseline Watch Time are explicit synthetic fixture inputs; +1s Watch Time via HTTP is API instrumentation, not browser playback evidence.',
        };
        fs.writeFileSync(path.join(process.env.S6_PRIVATE_DIR, 'official-session.json'), JSON.stringify({ instructorToken: env.tokens.instructor, cases: fixture.cases }), { mode: 0o600 });
        const app = express();
        app.get('/__official/ready', (req, res) => res.json({ ready: true }));
        app.get('/__official/report', (req, res) => res.json({ ...provenance, baseline, activity, attempts: fixture.attempts }));
        app.post('/__official/activity/:key', async (req, res) => {
            const key = req.params.key;
            if (!fixture.cases[key] || activity[key]) return res.status(409).json({ code: 'ACTIVITY_ALREADY_RUN_OR_UNKNOWN' });
            try {
                activity[key] = await verifyAfterActivity(env, fixture, key, baseline[key].frozen);
                res.json(activity[key]);
            } catch (error) { console.error(error.message); res.status(500).json({ code: 'OFFICIAL_QA_ASSERTION_FAILED' }); }
        });
        app.use('/api', (req, res) => {
            const upstream = http.request(env.base + req.originalUrl, { method: req.method, headers: req.headers }, reply => {
                res.writeHead(reply.statusCode, reply.headers); reply.pipe(res);
            });
            upstream.on('error', () => res.status(502).end()); req.pipe(upstream);
        });
        app.use(express.static(path.join(root, 'frontend/dist')));
        app.get('/{*route}', (req, res) => res.sendFile(path.join(root, 'frontend/dist/index.html')));
        server = app.listen(5198, '127.0.0.1');
        await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
        process.once('SIGTERM', () => { stop().then(() => process.exit(0)); });
        process.once('SIGINT', () => { stop().then(() => process.exit(0)); });
        console.log('Official #42 QA ready: isolated schema, restricted runtime/operator, loopback 5198.');
    } catch (error) { await stop(); throw error; }
}
main().catch(error => { console.error(error.message); process.exit(1); });
