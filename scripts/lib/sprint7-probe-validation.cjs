const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const manifest = require('../fixtures/sprint7-product-manifest.json');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fail = code => { const error = new Error(code); error.code = code; throw error; };

// Inspect JSON keys, including objects inside arrays. Values such as a lesson
// title containing "isCorrect" must not produce a false leak finding.
function assertSafeDto(value) {
  const pending = [value], seen = new WeakSet();
  const forbidden = new Set(['password', 'passwordhash', 'accesstoken', 'refreshtoken',
    'iscorrect', 'awardedpoints', 'stack', 'stacktrace', 'answer', 'answers', 'answeroptions']);
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== 'object' || seen.has(item)) continue;
    seen.add(item);
    for (const key of Object.keys(item)) {
      const normalized = key.replaceAll('_', '').toLowerCase();
      if (forbidden.has(normalized) || /^(selectedoption|correctoption|correctanswer)/.test(normalized))
        fail('FORBIDDEN_RESPONSE_FIELD');
      pending.push(item[key]);
    }
  }
}

function verifyProductSnapshot(directory, expected = manifest) {
  try {
    const root = fs.realpathSync(directory);
    const verified = [];
    for (const file of [...expected.productFiles, ...expected.snapshotFiles]) {
      if (path.isAbsolute(file.path) || file.path.split('/').includes('..')) fail('SOURCE_MISMATCH');
      const resolved = fs.realpathSync(path.join(root, file.path));
      if (!resolved.startsWith(root + path.sep)) fail('SOURCE_MISMATCH');
      const actual = hash(fs.readFileSync(resolved));
      if (actual !== file.sha256) fail('SOURCE_MISMATCH');
      verified.push({ path: file.path, sha256: actual });
    }
    // A copied revision must not gain extra runtime modules or an app .env.
    const allowed = new Set(expected.productFiles.map(f => f.path));
    function inspect(relative) {
      for (const entry of fs.readdirSync(path.join(root, relative), { withFileTypes: true })) {
        if (relative === 'backend' && ['node_modules', 'tests', 'coverage'].includes(entry.name)) continue;
        const name = relative + '/' + entry.name;
        if (entry.isSymbolicLink()) fail('SOURCE_MISMATCH');
        if (entry.isDirectory()) inspect(name);
        else if ((/\.(?:js|cjs|mjs|json|sql)$/.test(entry.name) || entry.name === '.env') && !allowed.has(name))
          fail('SOURCE_MISMATCH');
      }
    }
    inspect('backend'); inspect('migrations');
    return { productSha: expected.productSha, snapshotSha: expected.snapshotSha,
      manifestSha256: hash(JSON.stringify(expected)), verifiedFiles: verified,
      scope: expected.scope };
  } catch { fail('SOURCE_MISMATCH'); }
}
module.exports = { assertSafeDto, verifyProductSnapshot };
