'use strict';
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { randomBytes } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const SECRET_NAMES = ['database_password', 'runtime_password', 'snapshot_password', 'jwt_access', 'jwt_refresh', 'demo_password'];
const fail = code => { const error = new Error(code); error.code = code; throw error; };
function portNumber(value) {
  if (!/^\d+$/.test(String(value)) || Number(value) < 1024 || Number(value) > 65535)
    fail('LOCAL_PORT_INVALID');
  return Number(value);
}
function privateDirectory(value, repository) {
  if (!value || !path.isAbsolute(value)) fail('LOCAL_PRIVATE_ABSOLUTE_PATH_REQUIRED');
  const requested = path.resolve(value), root = fs.realpathSync(repository);
  let parent = requested;
  while (!fs.existsSync(parent)) parent = path.dirname(parent);
  const actual = path.resolve(fs.realpathSync(parent), path.relative(parent, requested));
  if (actual === root || actual.startsWith(root + path.sep) || /[\r\n']/.test(actual))
    fail('LOCAL_PRIVATE_OUTSIDE_REPOSITORY_REQUIRED');
  if (fs.existsSync(requested) && fs.lstatSync(requested).isSymbolicLink())
    fail('LOCAL_PRIVATE_SYMLINK_REFUSED');
  return actual;
}
function file(directory, name) {
  const target = path.join(directory, name);
  const stat = fs.lstatSync(target);
  if (!stat.isFile() || stat.isSymbolicLink() ||
      (process.platform !== 'win32' && (stat.mode & 0o077))) fail('LOCAL_PRIVATE_FILE_MODE_INVALID');
  return fs.readFileSync(target, 'utf8');
}
function save(directory, name, value) {
  fs.writeFileSync(path.join(directory, name), value, { mode: 0o600, flag: 'wx' });
}
function validateState(state, root) {
  if (state.version !== 1 || state.kind !== 'EDUTRACK_S7_LOCAL' ||
      state.repository !== fs.realpathSync(root) ||
      !/^edutrack-s7-ac11-[a-f0-9]{8}$/.test(state.project) ||
      typeof state.advancedEnabled !== 'boolean') fail('LOCAL_STATE_INVALID');
  portNumber(state.port);
  return state;
}
function readState(directory, root) {
  if (process.platform !== 'win32' && (fs.statSync(directory).mode & 0o077))
    fail('LOCAL_PRIVATE_DIRECTORY_MODE_INVALID');
  const state = validateState(JSON.parse(file(directory, 'state.json')), root);
  for (const name of SECRET_NAMES)
    if (!/^[a-f0-9]{48}$/.test(file(directory, name).trim())) fail('LOCAL_SECRET_INVALID');
  file(directory, 'compose.env');
  return state;
}
async function availablePort(preferred) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', error => {
      if (preferred && error.code === 'EADDRINUSE') availablePort(0).then(resolve, reject);
      else reject(error);
    });
    server.listen(preferred, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(error => error ? reject(error) : resolve(port));
    });
  });
}
async function prepare(directory, root, requestedPort) {
  const target = privateDirectory(directory, root);
  if (fs.existsSync(path.join(target, 'state.json'))) {
    const state = readState(target, root);
    if (requestedPort !== undefined && state.port !== portNumber(requestedPort)) fail('LOCAL_EXISTING_PORT_MISMATCH');
    return { directory: target, state, created: false };
  }
  if (fs.existsSync(target) && fs.readdirSync(target).length) fail('LOCAL_NONEMPTY_DIRECTORY_REFUSED');
  if (process.platform !== 'win32' && fs.existsSync(target) && (fs.statSync(target).mode & 0o077))
    fail('LOCAL_PRIVATE_DIRECTORY_MODE_INVALID');
  const port = requestedPort === undefined ? await availablePort(5173) : portNumber(requestedPort);
  fs.mkdirSync(target, { recursive: true, mode: 0o700 });
  const state = { version: 1, kind: 'EDUTRACK_S7_LOCAL', repository: fs.realpathSync(root),
    project: 'edutrack-s7-ac11-' + randomBytes(4).toString('hex'), port, advancedEnabled: true,
    createdAt: new Date().toISOString() };
  for (const name of SECRET_NAMES) save(target, name, randomBytes(24).toString('hex') + '\n');
  // Empty env file prevents Compose from reading the application's repository .env.
  save(target, 'compose.env', '');
  save(target, 'state.json', JSON.stringify(state, null, 2) + '\n');
  return { directory: target, state, created: true };
}
function composeSettings(directory, root, state) {
  validateState(state, root);
  return { args: ['compose', '--project-name', state.project, '--env-file', path.join(directory, 'compose.env'),
    '--file', path.join(root, 'docker-compose.yml')],
    env: { ...process.env, S7_PRIVATE_DIR: directory, S7_HTTP_PORT: String(state.port),
      S7_LOCAL_UID: String(process.getuid?.() ?? 1000), S7_LOCAL_GID: String(process.getgid?.() ?? 1000),
      S7_ADVANCED_ANALYTICS_ENABLED: String(state.advancedEnabled) } };
}
function assertLocalDocker(execute = execFileSync, env = process.env) {
  const endpoint = env.DOCKER_HOST || execute('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env }).trim();
  if (!/^(unix:\/\/\/|npipe:\/\/)/.test(endpoint)) fail('LOCAL_DOCKER_ENDPOINT_REQUIRED');
}
module.exports = { SECRET_NAMES, portNumber, privateDirectory, prepare, readState, composeSettings, assertLocalDocker };
