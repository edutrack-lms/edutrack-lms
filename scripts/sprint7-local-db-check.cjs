'use strict';
const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const { privateDirectory, readState, composeSettings, assertLocalDocker } = require('./local/control.cjs');
try {
  const [privatePath, output, ...extra] = process.argv.slice(2);
  if (!output || extra.length || fs.existsSync(output)) throw new Error('LOCAL_CHECK_ARGUMENT');
  const root = path.resolve(__dirname, '..'), directory = privateDirectory(privatePath, root);
  const state = readState(directory, root); assertLocalDocker();
  const settings = composeSettings(directory, root, state);
  const text = execFileSync('docker', [...settings.args, 'run', '--rm', '--no-deps', 'initialize',
    'node', 'scripts/local/check-database.cjs'], { cwd:root, env:settings.env, encoding:'utf8',
    stdio:['ignore','pipe','pipe'] });
  const report = JSON.parse(text.trim());
  if (report.status !== 'PASS') throw new Error('LOCAL_CHECK_FAILED');
  fs.writeFileSync(output, JSON.stringify(report,null,2)+'\n', {flag:'wx',mode:0o600});
  console.log(JSON.stringify({status:report.status,tables:report.tables,report:output}));
} catch { console.error('LOCAL_DATABASE_CHECK_FAILED (private values omitted)'); process.exitCode = 1; }
