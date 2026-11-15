const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { assertSafeDto, verifyProductSnapshot } = require('../../scripts/lib/sprint7-probe-validation.cjs');

for (const key of ['isCorrect', 'is_correct', 'passwordHash', 'password_hash', 'accessToken', 'access_token',
  'refreshToken', 'refresh_token', 'selectedOptionIds', 'selected_option_ids', 'awardedPoints', 'awarded_points',
  'correctAnswer', 'correct_answer', 'correctOptionId', 'correct_option_id', 'answers', 'answer_options', 'stack', 'stackTrace', 'stack_trace']) {
  test('rejects forbidden field nested inside items: ' + key, () => {
    for (const value of [true, false, null])
      assert.throws(() => assertSafeDto({ items: [{ nested: [{ [key]: value }] }] }), { code: 'FORBIDDEN_RESPONSE_FIELD' });
  });
}
test('exact reviewer payload isCorrect is rejected', () => {
  assert.throws(() => assertSafeDto({ items: [{ isCorrect: true }] }), { code: 'FORBIDDEN_RESPONSE_FIELD' });
});
test('safe nested metrics, nulls and text values remain valid', () => {
  assert.doesNotThrow(() => assertSafeDto({ items: [{ title: 'isCorrect / password_hash',
    hardestQuestion: { questionId: 'id', correctAttempts: 2, successRate: 50 }, metrics: { averageQuizScore: null } }] }));
});

function fixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tu-source-check-'));
  const files = { 'backend/index.js': 'module.exports = {};\n', 'migrations/001.sql': 'SELECT 1;\n', 'scripts/runner.cjs': '// runner\n' };
  for (const [name, value] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true }); fs.writeFileSync(path.join(root, name), value);
  }
  const entry = name => ({ path: name, sha256: createHash('sha256').update(files[name]).digest('hex') });
  const manifest = { productSha: 'verified-product', snapshotSha: 'verified-runner',
    productFiles: ['backend/index.js', 'migrations/001.sql'].map(entry), snapshotFiles: [entry('scripts/runner.cjs')] };
  try { run(root, manifest); } finally { fs.rmSync(root, { recursive: true, force: true }); }
}
test('report provenance comes from the manifest actually verified', () => fixture((root, manifest) => {
  const result = verifyProductSnapshot(root, manifest);
  assert.equal(result.productSha, 'verified-product'); assert.equal(result.snapshotSha, 'verified-runner');
  assert.equal(result.verifiedFiles.length, 3); assert.match(result.manifestSha256, /^[a-f0-9]{64}$/);
}));
for (const name of ['backend/index.js', 'migrations/001.sql', 'scripts/runner.cjs']) {
  test('different product, migration or runner bytes fail: ' + name, () => fixture((root, manifest) => {
    fs.appendFileSync(path.join(root, name), '// changed');
    assert.throws(() => verifyProductSnapshot(root, manifest), { code: 'SOURCE_MISMATCH' });
  }));
}
for (const name of ['backend/extra.js', 'backend/.env', 'migrations/007.sql']) {
  test('unexpected runtime/config/migration file fails: ' + name, () => fixture((root, manifest) => {
    fs.writeFileSync(path.join(root, name), 'unexpected');
    assert.throws(() => verifyProductSnapshot(root, manifest), { code: 'SOURCE_MISMATCH' });
  }));
}
test('missing manifest file fails', () => fixture((root, manifest) => {
  fs.unlinkSync(path.join(root, 'backend/index.js'));
  assert.throws(() => verifyProductSnapshot(root, manifest), { code: 'SOURCE_MISMATCH' });
}));
test('CLI refuses a different source before private config, DB or product code is opened', () => fixture((root) => {
  const marker = path.join(root, 'executed');
  fs.writeFileSync(path.join(root, 'backend/index.js'), `require('fs').writeFileSync(${JSON.stringify(marker)}, 'bad');`);
  const output = path.join(root, 'report.json');
  const result = spawnSync(process.execPath, [path.resolve(__dirname, '../../scripts/sprint7-tu-api-probes.cjs'),
    path.join(root, 'nonexistent-private-config.json'), root, output], { encoding: 'utf8', timeout: 3000 });
  assert.equal(result.status, 1); assert.match(result.stderr, /SOURCE_MISMATCH/);
  assert.equal(fs.existsSync(marker), false); assert.equal(fs.existsSync(output), false);
}));
