'use strict';
// Transcription of Linh's merged oracle. No product service is imported.
// Review of these generated rows remains separate from review of the source document.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '../../..');
const sourceSha = 'b3173bbb8a45d72801d581851742b26e8f87049e';
const sourcePath = 'docs/sprint7-ground-truth.md';
const sourceHash = '07ef924240f8f5edc7b47341c8bf553e5e293e84feab2623d163cfc828b90bc6';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const bases = {
  AB: ['docs/evidence/sprint7-an-alignment-20261120/AB/raw.json', '8a59640f1dc42fa8bd3af8f76d1105d4b0be59743a63255ee9de12d51ab13af5'],
  C: ['docs/evidence/sprint7-an-ground-truth-20261119/C/raw.json', '7b128a58f53c6f5ff413e470b246d2cbb37690d303a37cf32d65983ecc7c813a'],
  D: ['docs/evidence/sprint7-an-alignment-20261120/D/raw.json', 'c18773604cecc7c6d863d8fdb3e86c9dc9a4fe57c3fc9f34cb24dbf59b1bccb6'],
};
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
function leaves(value, pointer = '') {
  if (value === null || typeof value !== 'object' || !Object.keys(value).length) return [[pointer, value]];
  return Object.entries(value).flatMap(([key, item]) => leaves(item, pointer + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1')));
}
function build(document, rawBases) {
  assert.equal(hash(document), sourceHash, 'SOURCE_CHANGED_REVIEW_REQUIRED');
  const text = document.toString('utf8');
  const payloads = [...text.matchAll(/```json\s*([\s\S]*?)```/g)].map(m => JSON.parse(m[1]));
  assert.equal(payloads.length, 5);
  const known = Object.fromEntries([...text.matchAll(/\|[^\n]*`([a-z0-9_]+)`\s*\|\s*`([a-f0-9-]{36})`/g)].map(m => [m[1], m[2]]));
  const source = { sha: sourceSha, path: sourcePath, sha256: sourceHash, author: 'Trần Nguyễn Nhật Linh',
    transcriptionBy: 'Quân', transcriptionPeerReview: 'PENDING', acceptance: 'PENDING_PEER_UI_MATRIX_NFR' };
  const packs = {};
  for (const key of Object.keys(bases)) {
    assert.equal(hash(rawBases[key]), bases[key][1], 'BASE_ARTIFACT_CHANGED');
    const raw = JSON.parse(rawBases[key]);
    raw.author = 'Linh #163 merged source; transcription by Quân pending peer review';
    raw.independentFromImplementation = false; // Never promote a transcription by setting a flag.
    if (key === 'C') {
      const module = raw.tables.modules[0];
      raw.tables.lessons.forEach(l => { assert.equal(l.module_id, module.id); l.module_id = known.mod_c1; });
      module.id = known.mod_c1;
      assert.equal(raw.tables.questions[0].id, known.ques_c1);
      const sessions = [...text.matchAll(/^\| `watch_c(\d)` \| `std_c(\d)` \| `([^`]+)` \| (\d+) \| (\d+) \|/gm)];
      assert.equal(sessions.length, 7);
      for (const [i, m] of sessions.entries()) {
        assert.equal(Number(m[1]), i);
        const row = raw.tables.watch_sessions[i];
        assert.equal(row.student_id, raw.tables.users[Number(m[2])].id);
        assert.equal(row.session_watch_seconds, Number(m[4]));
        assert.equal(row.max_position, Number(m[5]));
        row.started_at = row.tracking_started_at = m[3];
      }
    }
    if (key === 'D') {
      const [video, q1, q2] = raw.tables.lessons;
      assert.equal(video.id, known.les_d_v1); assert.equal(q1.id, known.les_d_q1); assert.equal(q2.id, known.les_d_q2);
      q1.required = true; q2.required = false;
      const cells = text.split('\n').filter(line => /^\| `std_d[1-6]` \| `les_d_/.test(line))
        .map(line => line.split('|').slice(1, -1).map(cell => cell.trim()));
      assert.equal(cells.length, 12);
      raw.tables.lesson_progress = [];
      for (const row of cells) {
        const studentAlias = row[0].match(/`([^`]+)`/)[1], lessonAlias = row[1].match(/`([^`]+)`/)[1];
        if (row[2].includes('Không')) continue;
        assert.equal(row[2], 'Có'); assert.match(row[3], /^`(?:true|false)`$/);
        const idHex = hash('quan-merged-progress:' + studentAlias + ':' + lessonAlias).slice(0, 32).split('');
        idHex[12] = '4'; idHex[16] = '8'; const h = idHex.join('');
        raw.tables.lesson_progress.push({ id: [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-'),
          student_id: raw.tables.users[Number(studentAlias.slice(-1))].id, lesson_id: known[lessonAlias],
          completed: row[3] === '`true`', percent: Number(row[4]), last_position: Number(row[5]),
          updated_at: row[6].match(/`([^`]+)`/)[1] });
      }
      assert.equal(raw.tables.lesson_progress.length, 10);
    }
    const selected = key === 'AB' ? payloads.slice(0, 2) : key === 'C' ? payloads.slice(2, 4) : payloads.slice(4);
    const rawBytes = Buffer.from(JSON.stringify(raw, null, 2) + '\n');
    const cases = [];
    selected.forEach((body, i) => {
      const request = raw.requests[i]; assert.equal(body.generatedAt, raw.asOf);
      cases.push({ id: request.id + '-HTTP', dataset: request.dataset, channel: 'api', pointer: '/api/' + request.id + '/status', expected: 200 });
      // Whole-object assertion catches unexpected fields/array length; leaves locate discrepancies.
      cases.push({ id: request.id + '-BODY', dataset: request.dataset, channel: 'api', pointer: '/api/' + request.id + '/body', expected: body });
      leaves(body).forEach(([pointer, expected], index) => cases.push({ id: request.id + '-FIELD-' + index,
        dataset: request.dataset, channel: 'api', pointer: '/api/' + request.id + '/body' + pointer, expected }));
    });
    const dataset = raw.datasets[0];
    Object.entries(raw.tables).forEach(([table, rows]) => cases.push({ id: 'S7-' + key + '-ROWS-' + table.toUpperCase().replaceAll('_','-'),
      dataset, channel: 'db', pointer: '/db/counts/' + table, expected: rows.length }));
    cases.push({ id: 'S7-' + key + '-READONLY', dataset, channel: 'db', pointer: '/db/inventoryUnchanged', expected: true });
    const expected = { version: 1, kind: 'INDEPENDENT_SPRINT7_EXPECTED', author: source.author,
      independentFromImplementation: true, rawInputSha256: hash(rawBytes), asOf: raw.asOf, source, cases };
    packs[key] = { raw, rawBytes, expected, source };
  }
  return packs;
}
function convert(output) {
  assert.ok(path.isAbsolute(output) && !fs.existsSync(output), 'NEW_ABSOLUTE_OUTPUT_REQUIRED');
  // Pin bytes, not availability of ancestor commits in a shallow CI checkout.
  const document = fs.readFileSync(path.join(root, sourcePath));
  const rawBases = Object.fromEntries(Object.entries(bases).map(([key, [file]]) => [key, fs.readFileSync(path.join(root, file))]));
  const packs = build(document, rawBases);
  fs.mkdirSync(output, { recursive: true, mode: 0o700 });
  const manifest = { version: 1, source: packs.AB.source, officialPass: 0, packs: [] };
  for (const [key, pack] of Object.entries(packs)) {
    const dir = path.join(output, key); fs.mkdirSync(dir, { mode: 0o700 });
    fs.writeFileSync(path.join(dir, 'raw.json'), pack.rawBytes, { flag: 'wx', mode: 0o600 });
    write(path.join(dir, 'expected.json'), pack.expected);
    manifest.packs.push({ key, rawSha256: hash(pack.rawBytes), expectedSha256: hash(fs.readFileSync(path.join(dir,'expected.json'))),
      asOf: pack.raw.asOf, requests: pack.raw.requests.map(r => r.id), cases: pack.expected.cases.length });
  }
  write(path.join(output, 'manifest.json'), manifest);
  return manifest;
}
if (require.main === module) console.log(JSON.stringify(convert(path.resolve(process.argv[2])), null, 2));
module.exports = { build, convert, leaves, bases, sourceSha, sourcePath, sourceHash };
