'use strict';
// Runs a technical collection, then compares the complete merged document oracle.
// A passing comparison does not approve the generated row transcription.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readPrivate, readPrivateJsonSource } = require('../../../scripts/lib/sprint7-load-evidence.cjs');
const { compareExpected } = require('../../../scripts/lib/sprint7-expected-comparison.cjs');
const { validateDatabase, sha256 } = require('../../../scripts/lib/sprint7-official-input.cjs');
const root = path.resolve(__dirname, '../../..');
const q = name => { assert.match(name,/^[a-z][a-z0-9_]*$/); return '"'+name+'"'; };
async function check(inputDirectory, outputDirectory) {
  assert.ok(path.isAbsolute(inputDirectory) && path.isAbsolute(outputDirectory) && !fs.existsSync(outputDirectory));
  const outputParent = fs.realpathSync(path.dirname(outputDirectory));
  assert.ok(outputParent!==root && !outputParent.startsWith(root+path.sep));
  const report = { version:1, kind:'MERGED_SOURCE_API_DB_COMPARISON',
    officialPass:0, acceptance:'PENDING_TRANSCRIPTION_PEER_UI_MATRIX_NFR', packs:[],
    checkoutSha:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
    toolingSha256:Object.fromEntries(['merged-source-intake.cjs','merged-source-check.cjs'].map(name=>[name,sha256(fs.readFileSync(path.join(__dirname,name)))])) };
  fs.mkdirSync(outputDirectory,{mode:0o700});
  for(const key of ['AB','C','D']) {
    const dir=path.join(inputDirectory,key), configFile=path.join(dir,'config.private.json');
    const config=readPrivate(configFile);
    const expectedSource=readPrivateJsonSource(config.expectedFile), rawSource=readPrivateJsonSource(config.rawFile);
    assert.equal(expectedSource.value.rawInputSha256,rawSource.sha256);
    const actualDir=path.join(outputDirectory,key);
    execFileSync(process.execPath,[path.join(root,'scripts/sprint7-official-qa.cjs'),configFile,actualDir,'--technical'],
      {cwd:root,stdio:['ignore','pipe','pipe'],timeout:120000});
    const actual=readPrivate(path.join(actualDir,'actual.private.json'));
    const collection=readPrivate(path.join(actualDir,'comparison.json'));
    const access=readPrivate(path.join(actualDir,'access.private.json'));
    assert.equal(collection.status,'TECHNICAL_FIXTURE_COLLECTED');
    assert.equal(collection.rawInputSha256,rawSource.sha256);
    const comparison=compareExpected(expectedSource.value,actual);
    const target=validateDatabase(access.databaseUrl);
    const { Pool } = require(path.join(root,'backend/node_modules/pg'));
    const db=new Pool({connectionString:target.toString(),max:1,options:`-c search_path=${access.schema} -c timezone=UTC -c default_transaction_read_only=on`});
    const dbChecks=[];
    try {
      // Compare every explicitly supplied raw column using PostgreSQL's own types,
      // including microseconds and NUMERIC. Unspecified database defaults are outside this check.
      for(const [table,rows] of Object.entries(rawSource.value.tables)) {
        if(!rows.length) continue;
        const columns=Object.keys(rows[0]);
        const sql=`SELECT count(*)::int AS checked,count(*) FILTER (WHERE a.id IS NULL OR ROW(${columns.map(c=>'a.'+q(c)).join(',')}) IS DISTINCT FROM ROW(${columns.map(c=>'r.'+q(c)).join(',')}))::int AS mismatches FROM jsonb_populate_recordset(NULL::${q(access.schema)}.${q(table)},$1::jsonb) r LEFT JOIN ${q(access.schema)}.${q(table)} a ON a.id=r.id`;
        const result=(await db.query(sql,[JSON.stringify(rows)])).rows[0];
        dbChecks.push({table,checkedRows:result.checked,checkedColumns:columns.length,mismatches:result.mismatches,
          status:result.checked===rows.length&&result.mismatches===0?'PASS':'FAIL'});
      }
      if(key==='D') {
        const completed=(await db.query('SELECT u.id,count(p.id) FILTER (WHERE p.completed)::int AS completed FROM users u LEFT JOIN lesson_progress p ON p.student_id=u.id WHERE u.role=$1 GROUP BY u.id ORDER BY u.id',['student'])).rows;
        dbChecks.push({id:'D-COMPLETED-COUNTS',expected:[0,1,1,0,1,2],actual:completed.map(r=>r.completed),
          status:JSON.stringify(completed.map(r=>r.completed))==='[0,1,1,0,1,2]'?'PASS':'FAIL'});
      }
    } finally { await db.end(); }
    const pack={key,source:expectedSource.value.source,asOf:actual.asOf,rawInputSha256:rawSource.sha256,
      sourceExpectedSha256:expectedSource.sha256,comparison,dbChecks,inventory:collection.inventory,
      runtimeSource:collection.runtimeSource,requestCount:collection.requestCount};
    report.packs.push(pack);
    // Synthetic payloads are safe to hand over; access.private.json is deliberately excluded.
    fs.writeFileSync(path.join(actualDir,'source-comparison.json'),JSON.stringify(pack,null,2)+'\n',{mode:0o600});
  }
  const cases=report.packs.flatMap(p=>p.comparison.cases), checks=report.packs.flatMap(p=>p.dbChecks);
  report.counts={providedAssertions:cases.length,pass:cases.filter(c=>c.status==='PASS').length,
    fail:cases.filter(c=>c.status!=='PASS').length,rawTableChecks:checks.length,
    rawTableFailures:checks.filter(c=>c.status!=='PASS').length};
  report.status=report.counts.fail||report.counts.rawTableFailures?'FAIL':'SOURCE_COMPARISON_PASS';
  fs.writeFileSync(path.join(outputDirectory,'report.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});
  console.log(JSON.stringify({status:report.status,counts:report.counts,officialPass:0,acceptance:report.acceptance}));
  if(report.status==='FAIL') process.exitCode=1;
  return report;
}
if(require.main===module) check(path.resolve(process.argv[2]),path.resolve(process.argv[3])).catch(error=>{
  console.error('SOURCE_CHECK_FAILED',error.code||error.name);process.exitCode=1;
});
module.exports={check};
