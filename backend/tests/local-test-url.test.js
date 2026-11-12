const test = require('node:test');
const assert = require('node:assert/strict');
const { parse } = require('pg-connection-string');
const { localTestUrl } = require('../../scripts/lib/local-test-url.cjs');

for (const host of ['localhost', '127.0.0.1', '[::1]']) {
  test('allows an explicit loopback test database: ' + host, () => {
    const value = `postgresql://${host}:5432/edutrack_test`;
    assert.equal(localTestUrl(value).hostname, host);
    assert.equal(parse(value).database, 'edutrack_test');
  });
}
for (const suffix of ['?host=example.invalid', '?port=6543', '?dbname=production',
  '?database=production', '?options=-csearch_path%3Dpublic', '?sslmode=disable',
  '?%68ost=example.invalid', '#ignored']) {
  test('rejects driver override/ambiguous URI before connection: ' + suffix, () => {
    assert.throws(() => localTestUrl('postgresql://localhost/edutrack_test' + suffix),
      { code: 'ISOLATED_TEST_CONFIG_REQUIRED' });
  });
}
test('driver host override reproduces the original safety gap without connecting', () => {
  const value = 'postgresql://localhost/edutrack_test?host=example.invalid';
  assert.equal(new URL(value).hostname, 'localhost');
  assert.equal(parse(value).host, 'example.invalid');
  assert.throws(() => localTestUrl(value));
});
for (const value of ['postgresql://example.invalid/edutrack_test', 'postgresql://localhost/production',
  'postgresql://localhost/edutrack_test%2Fproduction', 'https://localhost/edutrack_test', 'invalid']) {
  test('rejects unsafe destination without exposing private input: ' + value, () => {
    assert.throws(() => localTestUrl(value, 'ISOLATED_DB_REQUIRED'),
      { code: 'ISOLATED_DB_REQUIRED', message: 'ISOLATED_DB_REQUIRED' });
  });
}
for (const script of ['tests/sprint7/load/seed-local.cjs', 'scripts/sprint7-explain.cjs']) {
  test('CLI rejects overrides before creating output or opening a pool: ' + script, () => {
    const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
    const { spawnSync } = require('node:child_process');
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tu-uri-guard-'));
    try {
      const input = path.join(directory, 'input.json'), output = path.join(directory, 'output.json');
      const url = 'postgresql://127.0.0.1:1/edutrack_test?host=example.invalid';
      fs.writeFileSync(input, JSON.stringify({ databaseUrl: url, connections: { runtime: url },
        schema: 's7_tu_guard', password: 'synthetic-test-only-value' }), { mode: 0o600 });
      const result = spawnSync(process.execPath, [path.resolve(__dirname, '../..', script), input, output],
        { encoding: 'utf8', timeout: 3000 });
      assert.equal(result.status, 1);
      assert.equal(fs.existsSync(output), false);
      assert.ok(!result.stderr.includes('example.invalid'));
    } finally { fs.rmSync(directory, { recursive: true, force: true }); }
  });
}
