const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { prepare, privateDirectory, readState, assertLocalDocker } = require('../../scripts/local/control.cjs');

async function fixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 's7-local-control-'));
  const repo = path.join(root, 'repo'); fs.mkdirSync(repo);
  try { await run(root, repo); } finally { fs.rmSync(root, { recursive: true, force: true }); }
}
test('private credentials cannot be created inside the repository or via a symlink into it', () => fixture(async (root, repo) => {
  assert.throws(() => privateDirectory(path.join(repo, 'private'), repo));
  const link = path.join(root, 'link'); fs.symlinkSync(repo, link, 'dir');
  assert.throws(() => privateDirectory(path.join(link, 'private'), repo));
  assert.equal(fs.readdirSync(repo).length, 0);
}));
test('an unrelated nonempty directory is refused without overwriting data', () => fixture(async (root, repo) => {
  const dir = path.join(root, 'private'); fs.mkdirSync(dir, { mode: 0o700 });
  fs.writeFileSync(path.join(dir, 'report.txt'), 'keep');
  await assert.rejects(prepare(dir, repo, 5178), { code: 'LOCAL_NONEMPTY_DIRECTORY_REFUSED' });
  assert.equal(fs.readFileSync(path.join(dir, 'report.txt'), 'utf8'), 'keep');
  assert.deepEqual(fs.readdirSync(dir), ['report.txt']);
}));
test('repeated preparation preserves credentials, project, port and creation time', () => fixture(async (root, repo) => {
  const dir = path.join(root, 'private');
  const first = await prepare(dir, repo, 5178);
  const before = fs.readdirSync(dir).map(name => [name, fs.readFileSync(path.join(dir, name), 'utf8')]);
  const second = await prepare(dir, repo, 5178);
  assert.equal(first.created, true); assert.equal(second.created, false);
  assert.deepEqual(second.state, first.state);
  assert.deepEqual(fs.readdirSync(dir).map(name => [name, fs.readFileSync(path.join(dir, name), 'utf8')]), before);
  await assert.rejects(prepare(dir, repo, 5179), { code: 'LOCAL_EXISTING_PORT_MISMATCH' });
}));
test('malformed project or another checkout cannot control an existing Compose deployment', () => fixture(async (root, repo) => {
  const dir = path.join(root, 'private'); await prepare(dir, repo, 5178);
  const other = path.join(root, 'other'); fs.mkdirSync(other);
  assert.throws(() => readState(dir, other), { code: 'LOCAL_STATE_INVALID' });
  const state = JSON.parse(fs.readFileSync(path.join(dir, 'state.json')));
  state.project = 'bookflow'; fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(state));
  assert.throws(() => readState(dir, repo), { code: 'LOCAL_STATE_INVALID' });
}));
test('readable-by-others or symlinked credential files fail before Docker', { skip: process.platform === 'win32' }, () => fixture(async (root, repo) => {
  const dir = path.join(root, 'private'); await prepare(dir, repo, 5178);
  const file = path.join(dir, 'runtime_password'); fs.chmodSync(file, 0o644);
  assert.throws(() => readState(dir, repo), { code: 'LOCAL_PRIVATE_FILE_MODE_INVALID' });
  fs.chmodSync(file, 0o600); const content = fs.readFileSync(file);
  fs.unlinkSync(file); const external = path.join(root, 'external'); fs.writeFileSync(external, content, { mode: 0o600 });
  fs.symlinkSync(external, file);
  assert.throws(() => readState(dir, repo), { code: 'LOCAL_PRIVATE_FILE_MODE_INVALID' });
}));
test('remote Docker hosts and remote selected contexts are refused', () => {
  let calls = 0;
  const remote = () => { calls++; return 'ssh://remote.example'; };
  assert.throws(() => assertLocalDocker(remote, { DOCKER_HOST: 'tcp://127.0.0.1:2375' }), { code: 'LOCAL_DOCKER_ENDPOINT_REQUIRED' });
  assert.equal(calls, 0);
  assert.throws(() => assertLocalDocker(remote, {}), { code: 'LOCAL_DOCKER_ENDPOINT_REQUIRED' });
  assert.equal(calls, 1);
  assert.doesNotThrow(() => assertLocalDocker(() => 'unix:///tmp/local-docker.sock', {}));
});
