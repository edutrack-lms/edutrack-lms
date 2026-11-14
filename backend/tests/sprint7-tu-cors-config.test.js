const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { readConfiguration } = require('../../scripts/sprint7-tu-cors-browser.cjs');

const posix = process.platform !== 'win32';
function privateFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tu-cors-config-'));
  const file = path.join(dir, 'qa.json');
  fs.chmodSync(dir, 0o700);
  fs.writeFileSync(file, JSON.stringify({ databaseUrl: 'postgresql://qa:synthetic@127.0.0.1:5547/edutrack_s7_tu_test' }), { mode: 0o600 });
  return { dir, file, close: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('CORS runner accepts only an explicit private local test configuration', { skip: !posix }, () => {
  const f = privateFixture();
  try {
    assert.equal(new URL(readConfiguration(f.file).databaseUrl).hostname, '127.0.0.1');
    assert.throws(() => readConfiguration('relative.json'), /PRIVATE_CONFIG_REQUIRED/);
    assert.throws(() => readConfiguration(path.resolve(__dirname, '../package.json')), /PRIVATE_CONFIG_REQUIRED/);
    fs.chmodSync(f.file, 0o644);
    assert.throws(() => readConfiguration(f.file), /PRIVATE_CONFIG_REQUIRED/);
  } finally { f.close(); }
});

test('CORS runner rejects remote, query overrides and application database URLs before imports/connections', { skip: !posix }, () => {
  const f = privateFixture();
  try {
    for (const databaseUrl of [
      'postgresql://qa:synthetic@db.example.test/edutrack_test',
      'postgresql://qa:synthetic@127.0.0.1/edutrack_test?host=db.example.test',
      'postgresql://qa:synthetic@127.0.0.1/edutrack_test#fragment',
      'postgresql://qa:synthetic@127.0.0.1/edutrack_lms',
      'https://127.0.0.1/edutrack_test',
    ]) {
      fs.writeFileSync(f.file, JSON.stringify({ databaseUrl }));
      assert.throws(() => readConfiguration(f.file), { code: 'ISOLATED_TEST_CONFIG_REQUIRED' });
    }
  } finally { f.close(); }
});

test('CORS CLI refuses an existing report before touching DB and omits private connection values', { skip: !posix }, () => {
  const f = privateFixture();
  try {
    const output = path.join(f.dir, 'existing.json');
    const original = 'existing report must survive\n';
    fs.writeFileSync(output, original, { mode: 0o600 });
    const result = spawnSync(process.execPath,
      [path.resolve(__dirname, '../../scripts/sprint7-tu-cors-browser.cjs'), f.file, output],
      { encoding: 'utf8', timeout: 5000 });
    assert.equal(result.status, 1);
    assert.equal(fs.readFileSync(output, 'utf8'), original);
    assert.match(result.stderr, /LOCAL_CORS_BROWSER_CHECK_FAILED/);
    assert.equal((result.stdout + result.stderr).includes('synthetic@'), false);
    assert.equal((result.stdout + result.stderr).includes('postgresql://'), false);
  } finally { f.close(); }
});
