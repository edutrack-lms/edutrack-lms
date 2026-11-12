'use strict';
const fs = require('node:fs');
const { compareExpected } = require('./lib/sprint7-expected-comparison.cjs');
function main() {
  const [expectedFile, actualFile, outputFile, ...extra] = process.argv.slice(2);
  if (extra.length || !expectedFile || !actualFile || !outputFile) throw new Error('EXPECTED_USAGE');
  const expected = fs.existsSync(expectedFile) ? JSON.parse(fs.readFileSync(expectedFile, 'utf8')) : null;
  const actual = expected ? JSON.parse(fs.readFileSync(actualFile, 'utf8')) : null;
  const report = compareExpected(expected, actual);
  // Deliberately omit raw payloads/credentials and never overwrite prior evidence.
  fs.writeFileSync(outputFile, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ status: report.status, counts: report.counts, missingDatasets: report.missingDatasets }));
  process.exitCode = report.status === 'PENDING_EXPECTED' ? 2 : report.counts.fail ? 1 : 0;
}
try { main(); } catch { console.error('EXPECTED_COMPARISON_FAILED (input values omitted)'); process.exitCode = 1; }
