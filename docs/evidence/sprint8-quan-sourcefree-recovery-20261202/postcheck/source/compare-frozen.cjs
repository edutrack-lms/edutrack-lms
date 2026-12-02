'use strict';
// Portable independent recomputation using only the public payload, never a DB.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { normalizedConstraints } = require('../../source/inventory.cjs');
const [frozenPath, restoredPath, postPath, outputPath] = process.argv.slice(2);
if (!frozenPath || !restoredPath || !postPath || !outputPath) throw new Error('FOUR_EXPLICIT_FILE_PATHS_REQUIRED');
const read = path => JSON.parse(fs.readFileSync(path));
const sha = path => createHash('sha256').update(fs.readFileSync(path)).digest('hex');
const frozen = read(frozenPath), restored = read(restoredPath), post = read(postPath);
assert.equal(sha(frozenPath), '7d2e852c26d1e8c4a8c0ec0acb247c0f5d9ee18ecaa6679332101e786b1d3e73');
assert.equal(frozen.data.length, 16);
const compared = [];
for (const name of Object.keys(frozen)) {
  const normalize = value => name === 'constraints' ? normalizedConstraints(value) : value;
  assert.deepEqual(normalize(restored[name]), normalize(frozen[name]), name + ': frozen versus restored');
  if (name !== 'data') assert.deepEqual(normalize(post[name]), normalize(frozen[name]), name + ': catalog after mutation');
  compared.push(name);
}
const increments = { watch_sessions: 1, audit_logs: 2, analytics_snapshots: 6 };
for (const item of frozen.data) {
  const after = post.data.find(row => row.table === item.table);
  if (Object.hasOwn(increments, item.table)) assert.equal(after.count, item.count + increments[item.table]);
  else assert.deepEqual(after, item, item.table + ': no mutation allowed');
}
const report = { status: 'PASS', scope: 'PUBLIC_FROZEN_BASELINE_RECOMPUTATION_ONLY_NOT_NEW_DB_EXECUTION',
  inputs: { frozenSha256: sha(frozenPath), restoredSha256: sha(restoredPath), postMutationSha256: sha(postPath) },
  frozenVersusRestoredTablesMatched: 16, catalogPartsCompared: compared.filter(x => x !== 'data'),
  mutationLedgerIncrements: increments, other13TablesUnchanged: true,
  normalization: 'Only the original two PG14 questions.chk_question_type forms, via unchanged timed-run comparator.',
  defaultAclScopeClarification: 'Original defaults covers schema scope only; global+public coverage is in separate postcheck evidence.',
  includedInOriginalRto: false };
fs.writeFileSync(outputPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
console.log(JSON.stringify({ status: report.status, frozenVersusRestoredTablesMatched: 16 }));
