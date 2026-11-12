'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { prepare, privateDirectory, readState, composeSettings, assertLocalDocker } = require('./local/control.cjs');
const root = path.resolve(__dirname, '..');
async function main() {
  const [action, directory, ...options] = process.argv.slice(2);
  const lessonId = action === 'review-video' ? options.shift() : undefined;
  if (!['prepare', 'up', 'status', 'down', 'review-video'].includes(action) ||
      (action === 'review-video' && !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(lessonId || '')) ||
      options.some(v => !/^--(?:port=\d+|advanced=(?:true|false))$/.test(v)) ||
      new Set(options.map(v => v.split('=')[0])).size !== options.length || (action !== 'up' && action !== 'prepare' && options.length))
    throw new Error('LOCAL_USAGE: node scripts/sprint7-local.cjs prepare|up|status|down|review-video ABSOLUTE_PRIVATE_DIR [LESSON_ID] [--port=5173] [--advanced=true|false]');
  const port = options.find(v => v.startsWith('--port='))?.slice(7);
  const target = privateDirectory(directory, root);
  const prepared = ['prepare', 'up'].includes(action) ? await prepare(target, root, port) :
    { directory: target, state: readState(target, root) };
  const { state } = prepared;
  const advanced = options.find(v => v.startsWith('--advanced='))?.slice(11);
  if (advanced !== undefined && state.advancedEnabled !== (advanced === 'true')) {
    state.advancedEnabled = advanced === 'true';
    fs.writeFileSync(path.join(target, 'state.json'), JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
  }
  if (action !== 'prepare') {
    assertLocalDocker();
    const settings = composeSettings(target, root, state);
    const suffix = action === 'up' ? ['up', '--build', '--detach', '--wait', '--wait-timeout', '180'] :
      action === 'down' ? ['down'] : action === 'review-video' ?
        ['exec','-T','backend','node','scripts/local/review-video.cjs',lessonId] : ['ps', '--all'];
    const result = spawnSync('docker', [...settings.args, ...suffix], { cwd: root, env: settings.env, stdio: 'inherit' });
    if (result.error || result.status !== 0) throw new Error('LOCAL_COMPOSE_FAILED');
  }
  console.log(JSON.stringify({ status: action.toUpperCase(), project: state.project,
    origin: `http://127.0.0.1:${state.port}`, privateDirectory: target,
    advancedEnabled: state.advancedEnabled, volumePolicy: 'PRESERVE' }));
}
if (require.main === module) main().catch(error => {
  console.error(/^(LOCAL_[A-Z_]+)(?::|$)/.test(error.message) ? error.message : 'LOCAL_COMMAND_FAILED (private values omitted)');
  process.exitCode = 1;
});
