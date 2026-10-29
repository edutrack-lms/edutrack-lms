require('../config/load-env');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pool } = require('../config/db');
const { createTechnicalFixture } = require('./lib/sprint6-db-fixture');
async function main() {
    let descriptor;
    try {
        const args = process.argv.slice(2), options = {};
        for (let i = 0; i < args.length; i += 2) {
            if (!['--tag', '--credentials-file'].includes(args[i]) || !args[i + 1]) throw new Error('S6_INVALID_ARGUMENTS');
            options[args[i]] = args[i + 1];
        }
        const filename = path.resolve(options['--credentials-file'] || '');
        const repository = path.resolve(__dirname, '../..');
        if (!options['--credentials-file'] || filename === repository || filename.startsWith(repository + path.sep))
            throw new Error('S6_PRIVATE_FILE_OUTSIDE_REPOSITORY_REQUIRED');
        descriptor = fs.openSync(filename, 'wx', 0o600);
        fs.fchmodSync(descriptor, 0o600);
        const sourceSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' }).trim();
        const result = await createTechnicalFixture(pool, { tag: options['--tag'], sourceSha });
        fs.writeFileSync(descriptor, JSON.stringify({ credentials: result.credentials,
            note: 'Private QA credentials. Existing passwords are never reset; REUSED returns no passwords.' }, null, 2));
        console.log(JSON.stringify(result.safeReport, null, 2));
    } catch (error) {
        console.error(JSON.stringify({ status: 'FAIL', code: /^S6_[A-Z_]+/.exec(error.message || '')?.[0] || 'S6_FIXTURE_FAILED' }));
        process.exitCode = 1;
    } finally { if (descriptor !== undefined) fs.closeSync(descriptor); await pool.end(); }
}
main();
