'use strict';
const { createHash } = require('node:crypto');
const fs = require('node:fs'),path = require('node:path');
const {execFileSync} = require('node:child_process');
const { compareExpected } = require('./sprint7-expected-comparison.cjs');
const { localTestUrl } = require('./local-test-url.cjs');
const TABLES = ['users','courses','modules','lessons','video_assets','quizzes','questions','options',
  'enrollments','submissions','answers','answer_options','lesson_progress','watch_sessions'];
const DATASETS = ['S7-A','S7-B','S7-C','S7-D'];
const ENDPOINTS = { overview:'analytics/overview', videos:'analytics/videos', quizzes:'analytics/quizzes', risk:'risk-students' };
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const object = value => value && !Array.isArray(value) && typeof value === 'object';
const fail = () => { throw new Error('OFFICIAL_INPUT_INVALID'); };
const sha256 = value => createHash('sha256').update(value).digest('hex');
function validateInput(raw, rawBytes, expected, { technical = false, productSha } = {}) {
  const asOf = raw?.asOf;
  if (!object(raw) || raw.version !== 1 || raw.kind !== 'SPRINT7_RAW_ROWS' ||
      typeof raw.author !== 'string' || !raw.author.trim() ||
      typeof raw.independentFromImplementation !== 'boolean' || (!technical && !raw.independentFromImplementation) ||
      typeof asOf !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(asOf) ||
      !Number.isFinite(Date.parse(asOf)) || new Date(asOf).toISOString().replace('.000Z','Z') !== asOf.replace('.000Z','Z') ||
      !Array.isArray(raw.datasets) || !raw.datasets.length || new Set(raw.datasets).size !== raw.datasets.length ||
      raw.datasets.some(d => !DATASETS.includes(d)) || !object(raw.tables) ||
      Object.keys(raw.tables).some(t => !TABLES.includes(t)) || !Array.isArray(raw.requests) ||
      !raw.requests.length || raw.requests.length > 500 || !/^[a-f0-9]{40}$/.test(productSha || '')) fail();
  let totalRows = 0;
  for (const [table, rows] of Object.entries(raw.tables)) {
    if (!Array.isArray(rows)) fail();
    totalRows += rows.length;
    const columns = Object.keys(rows[0] || {}).sort();
    if (rows.length && (!columns.length || columns.some(c => !/^[a-z][a-z0-9_]*$/.test(c)))) fail();
    const ids = new Set();
    for (const row of rows) {
      if (!object(row) || JSON.stringify(Object.keys(row).sort()) !== JSON.stringify(columns) ||
          Object.values(row).some(v => v !== null && !['string','number','boolean'].includes(typeof v))) fail();
      if (table !== 'answer_options') {
        if (!UUID.test(row.id || '') || ids.has(row.id.toLowerCase())) fail();
        ids.add(row.id.toLowerCase());
      }
    }
  }
  if (totalRows > 50000) fail();
  const users = new Map((raw.tables.users || []).map(u => [u.id, u]));
  const ids = new Set();
  for (const req of raw.requests) {
    if (!object(req) || !/^S7-[A-Z0-9-]+$/.test(req.id || '') || ids.has(req.id) ||
        !raw.datasets.includes(req.dataset) || !Object.hasOwn(ENDPOINTS, req.endpoint) ||
        !UUID.test(req.courseId || '') || req.actorId !== null && !users.has(req.actorId) ||
        Object.keys(req).some(k => !['id','dataset','endpoint','courseId','actorId','query'].includes(k)) ||
        req.query !== undefined && (!Array.isArray(req.query) || req.query.length > 20 || req.query.some(pair =>
          !Array.isArray(pair) || pair.length !== 2 || pair.some(v => typeof v !== 'string' || v.length > 1000)))) fail();
    ids.add(req.id);
  }
  const rawInputSha256 = sha256(rawBytes);
  if (!technical) {
    // Reuse strict comparator validation before creating a schema or opening any DB connection.
    compareExpected(expected, { version:1, productSha, rawInputSha256, asOf, data:{} });
    if (!expected || expected.rawInputSha256 !== rawInputSha256 || expected.asOf !== asOf ||
        expected.cases.some(c => !raw.datasets.includes(c.dataset)) || !expected.cases.some(c=>c.channel!=='ui')) fail();
  }
  return { raw, rawInputSha256, productSha, technical, expected,
    pendingUiCases: technical ? [] : expected.cases.filter(c => c.channel === 'ui').map(c => c.id) };
}
function validateDatabase(value) {
  const url = localTestUrl(value, 'OFFICIAL_LOCAL_TEST_DATABASE_REQUIRED');
  if (!/^edutrack_s7_[a-z0-9_]+_test$/.test(decodeURIComponent(url.pathname.slice(1)))) fail();
  return url;
}
function requestPath(req) {
  const query = new URLSearchParams(req.query || []).toString();
  return `/api/v1/courses/${req.courseId}/${ENDPOINTS[req.endpoint]}` + (query ? '?' + query : '');
}
function runtimeSources(root) {
  const git=args=>execFileSync('git',['-c','core.fsmonitor=false',...args],{cwd:root,encoding:'utf8'});
  const paths=[...new Set(git(['ls-files','--cached','--others','--exclude-standard','-z','--','backend','migrations'])
    .split('\0').filter(p=>p&&!p.startsWith('backend/tests/')))].sort();
  const files=paths.map(file=>{
    const absolute=path.join(root,file);
    if(fs.lstatSync(absolute).isSymbolicLink()||!fs.realpathSync(absolute).startsWith(fs.realpathSync(root)+path.sep))fail();
    return {path:file,sha256:sha256(fs.readFileSync(absolute))};
  });
  return {files,sha256:sha256(JSON.stringify(files)),dirty:!!git(['status','--porcelain','--untracked-files=normal','--',...paths]).trim()};
}
module.exports = { TABLES, DATASETS, ENDPOINTS, validateInput, validateDatabase, requestPath, sha256, runtimeSources };
