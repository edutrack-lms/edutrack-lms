const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawnSync } = require('node:child_process');
// This checks a Bash script for the Ubuntu CI runner, using POSIX mock bins.
const posix = { skip: process.platform === 'win32' };

function run(failures) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-install-retry-'));
  const bin = path.join(dir, 'bin'); fs.mkdirSync(bin);
  const mocks = {
    npx: `#!/bin/bash\nset -eu\nn=0; test ! -f "$RUNNER_TEMP/count" || n=$(cat "$RUNNER_TEMP/count")\nn=$((n+1)); echo "$n" > "$RUNNER_TEMP/count"\nprintf '%s\\n' "$*" >> "$RUNNER_TEMP/commands"\necho "mock-install-$n"\nif test "$n" -le "$MOCK_FAILURES"; then exit 100; fi\n`,
    sleep: '#!/bin/bash\nprintf "%s\\n" "$*" >> "$RUNNER_TEMP/sleeps"\n',
    timeout: '#!/bin/bash\nprintf "%s\\n" "$*" >> "$RUNNER_TEMP/timeouts"\nshift 2\nexec "$@"\n',
  };
  for (const [name, content] of Object.entries(mocks)) fs.writeFileSync(path.join(bin, name), content, { mode: 0o700 });
  try {
    const result = spawnSync('bash', [path.resolve(__dirname, '../../.github/scripts/install-playwright-chromium.sh')], {
      env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH, RUNNER_TEMP: dir, MOCK_FAILURES: String(failures) },
      encoding: 'utf8', timeout: 5000,
    });
    return { status: result.status, count: Number(fs.readFileSync(path.join(dir, 'count'), 'utf8')),
      commands: fs.readFileSync(path.join(dir, 'commands'), 'utf8').trim().split('\n'),
      waits: fs.existsSync(path.join(dir, 'sleeps')) ? fs.readFileSync(path.join(dir, 'sleeps'), 'utf8').trim().split('\n') : [],
      logs: fs.readdirSync(path.join(dir, 'edutrack-playwright-install')).sort().map(name => ({ name,
        text: fs.readFileSync(path.join(dir, 'edutrack-playwright-install', name), 'utf8') })),
      stderr: result.stderr };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
test('first successful install stops without retry or wait', posix, () => {
  const r = run(0); assert.equal(r.status, 0); assert.equal(r.count, 1); assert.deepEqual(r.waits, []);
  assert.match(r.logs[0].text, /mock-install-1/);
});
test('transient install failures keep all logs and wait before at most three attempts', posix, () => {
  const r = run(2); assert.equal(r.status, 0); assert.equal(r.count, 3);
  assert.deepEqual(r.waits, ['15', '15']);
  assert.deepEqual(r.logs.map(l => l.name), ['attempt-1.log', 'attempt-2.log', 'attempt-3.log']);
  for (let i = 0; i < 3; i++) {
    assert.equal(r.commands[i], '--no-install playwright install --with-deps chromium');
    assert.match(r.logs[i].text, new RegExp('mock-install-' + (i + 1)));
  }
});
test('persistent install failure stays a nonzero failure after exactly three attempts', posix, () => {
  const r = run(9); assert.equal(r.status, 100); assert.equal(r.count, 3);
  assert.equal(r.logs.length, 3); assert.deepEqual(r.waits, ['15', '15']);
  assert.match(r.stderr, /failed after 3 attempts/);
});
