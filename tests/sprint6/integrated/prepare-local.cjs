// Generate private local-only settings and an actual 120s H.264 file. No values
// are printed. Run outside an existing test DB/container lifecycle.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../../..');
const directory = process.argv[2] && path.resolve(process.argv[2]);
if (!directory || directory === root || directory.startsWith(root + path.sep)) throw new Error('Choose a private directory outside the repository.');
fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
const cfg = { host: '127.0.0.1', port: 55437, database: 'an_s6_test_20261102', user: 'postgres',
  password: randomBytes(32).toString('hex'), runtimeUser: 'an_s6_runtime', runtimePassword: randomBytes(32).toString('hex'),
  operatorUser: 'an_s6_operator', operatorPassword: randomBytes(32).toString('hex') };
for (const [name, content] of [
  ['database.json', JSON.stringify(cfg)],
  ['postgres.env', `POSTGRES_DB=${cfg.database}\nPOSTGRES_PASSWORD=${cfg.password}\nPOSTGRES_HOST_AUTH_METHOD=scram-sha-256\nPOSTGRES_INITDB_ARGS=--auth-host=scram-sha-256\n`],
]) fs.writeFileSync(path.join(directory, name), content, { flag: 'wx', mode: 0o600 });
const encode = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=480x270:rate=15',
  '-t', '120', '-c:v', 'libx264', '-preset', 'ultrafast', '-b:v', '700k', '-g', '30', '-movflags', '+faststart', '-pix_fmt', 'yuv420p', '-an', path.join(directory, 'tracking.mp4')], { stdio: ['ignore', 'ignore', 'pipe'] });
if (encode.status !== 0) throw new Error('FFmpeg failed; install ffmpeg with libx264 and use a fresh private directory.');
console.log('Private local configuration and 120-second H.264 media prepared. Secret values not logged.');
