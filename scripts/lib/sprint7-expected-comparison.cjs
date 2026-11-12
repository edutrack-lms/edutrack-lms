'use strict';
const { isDeepStrictEqual } = require('node:util');
const { createHash } = require('node:crypto');
const DATASETS = ['S7-A', 'S7-B', 'S7-C', 'S7-D'];
function invalid() { const e = new Error('EXPECTED_INPUT_INVALID'); e.code = 'EXPECTED_INPUT_INVALID'; throw e; }
function instant(value) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().replace('.000Z','Z') === value.replace('.000Z','Z');
}
function pointerValue(root, pointer) {
  if (typeof pointer !== 'string' || (pointer !== '' && !pointer.startsWith('/')) || /~(?![01])/.test(pointer)) invalid();
  let value = root;
  for (const encoded of pointer === '' ? [] : pointer.slice(1).split('/')) {
    const key = encoded.replaceAll('~1', '/').replaceAll('~0', '~');
    if (['__proto__', 'prototype', 'constructor'].includes(key)) invalid();
    if (value === null || typeof value !== 'object' || !Object.hasOwn(value, key)) return { found: false };
    value = value[key];
  }
  return { found: true, value };
}
function compareExpected(expected, actual) {
  if (!expected) return { version: 1, status: 'PENDING_EXPECTED', scope: 'PROVIDED_ASSERTIONS_ONLY',
    sprint7Acceptance: 'PENDING', missingDatasets: DATASETS, counts: { pass: 0, fail: 0 }, cases: [] };
  if (expected.version !== 1 || expected.kind !== 'INDEPENDENT_SPRINT7_EXPECTED' ||
      expected.independentFromImplementation !== true || typeof expected.author !== 'string' || !expected.author.trim() ||
      !Array.isArray(expected.cases) || !expected.cases.length || !/^[a-f0-9]{64}$/.test(expected.rawInputSha256) ||
      !instant(expected.asOf) || actual?.version !== 1 || !/^[a-f0-9]{40}$/.test(actual.productSha) ||
      actual.rawInputSha256 !== expected.rawInputSha256 || actual.asOf !== expected.asOf ||
      !actual.data || typeof actual.data !== 'object') invalid();
  const ids = new Set(), datasets = new Set();
  const cases = expected.cases.map(item => {
    if (!item || typeof item.id !== 'string' || !/^S7-[A-Z0-9-]+$/.test(item.id) || ids.has(item.id) ||
        !DATASETS.includes(item.dataset) || !['api', 'db', 'ui'].includes(item.channel) ||
        !Object.hasOwn(item, 'expected')) invalid();
    ids.add(item.id); datasets.add(item.dataset);
    const found = pointerValue(actual.data, item.pointer);
    // Exact JSON types: null is not 0; numeric strings are not numbers. Arrays
    // retain contract order. The harness never calculates the expected metrics.
    return { id: item.id, dataset: item.dataset, channel: item.channel, pointer: item.pointer,
      status: found.found && isDeepStrictEqual(item.expected, found.value) ? 'PASS' : 'FAIL',
      reason: !found.found ? 'ACTUAL_POINTER_MISSING' : isDeepStrictEqual(item.expected, found.value) ? null : 'VALUE_OR_TYPE_MISMATCH' };
  });
  const pass = cases.filter(c => c.status === 'PASS').length, fail = cases.length - pass;
  return { version: 1, status: fail ? 'FAIL' : 'COMPARISON_PASS', scope: 'PROVIDED_ASSERTIONS_ONLY',
    sprint7Acceptance: 'PENDING', productSha: actual.productSha, rawInputSha256: expected.rawInputSha256,
    asOf: expected.asOf, expectedAuthor: expected.author,
    expectedSha256: createHash('sha256').update(JSON.stringify(expected)).digest('hex'),
    missingDatasets: DATASETS.filter(d => !datasets.has(d)), counts: { pass, fail }, cases,
    limitations: ['Only supplied assertions were compared; this is not full AC/SEC/NFR/UI acceptance.',
      'Expected independence is a declared provenance that still requires peer review.'] };
}
module.exports = { compareExpected, pointerValue };
