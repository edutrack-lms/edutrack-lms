'use strict';
const fs = require('node:fs');
const lib = require('./lib/sprint7-load-evidence.cjs');
async function main(args = process.argv.slice(2)) {
    const [command, configFile, output, phase] = args;
    if (!['snapshot', 'monitor'].includes(command))
        throw new Error('SNAPSHOT_OR_MONITOR_REQUIRED');
    const cfg = lib.readPrivate(configFile), fixture = lib.readPrivate(cfg.fixtureFile), context = lib.validateConfig(cfg, fixture);
    // Reserve before loading pg or opening a connection; existing files are never overwritten.
    const fd = lib.reservePrivate(output);
    let pool, client;
    try {
        const source = lib.sourceMetadata(cfg);
        pool = lib.makePool(context);
        client = await pool.connect();
        const actual = command === 'snapshot' ? await lib.captureSnapshot(client, context, phase) : await lib.collectMonitoring(client, context);
        const report = { formatVersion: 1, runId: cfg.runId, pair: cfg.pair ?? null, vus: cfg.vus ?? null, purpose: cfg.purpose,
            source, declaredApplication: cfg.application, declaredConfigSha256: lib.sha256(cfg.application),
            configObservation: 'Caller declaration only; compare with the SUT launch config/revision separately; no environment/secrets copied.', ...actual };
        fs.writeFileSync(fd, JSON.stringify(report, null, 2) + '\n');
        console.log(JSON.stringify({ status: actual.status || 'SNAPSHOT_CAPTURED', kind: actual.kind, purpose: cfg.purpose,
            baselineClean: actual.baselineClean ?? null, seededFieldsMatch: actual.seededFieldsMatch ?? null, omissions: actual.omissions || [], fullLoadResult: false }));
    }
    catch (_) {
        fs.writeFileSync(fd, JSON.stringify({ status: 'COLLECTION_FAILED', code: 'READ_ONLY_EVIDENCE_FAILED', fullLoadResult: false }) + '\n');
        throw new Error('READ_ONLY_EVIDENCE_FAILED');
    }
    finally {
        if (client)
            client.release();
        if (pool)
            await pool.end();
        fs.closeSync(fd);
    }
}
if (require.main === module)
    main().catch(() => { console.error('EVIDENCE_FAILED; private config/output and dedicated test DB required; no driver details printed.'); process.exitCode = 1; });
module.exports = { main };
