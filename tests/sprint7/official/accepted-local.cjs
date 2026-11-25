// Linux: exact accepted inputs, official runner without --technical, fresh local DB only.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync, spawn } = require('node:child_process')
const { setTimeout: delay } = require('node:timers/promises')
const { readHandoff, runtimeSha, reportSha256, hash } = require('./accepted-handoff.cjs')
const quote = identifier => { assert.match(identifier, /^[a-z][a-z0-9_]*$/); return '"' + identifier + '"' }

async function main() {
  process.umask(0o077)
  const [runtime, handoff, privateRoot, ownerConfig, databaseName] = process.argv.slice(2)
  assert.equal(process.argv.length, 7, 'Usage: node accepted-local.cjs RUNTIME HANDOFF NEW_PRIVATE_ROOT OWNER_CONFIG NEW_TEST_DATABASE')
  for (const value of [runtime, handoff, privateRoot, ownerConfig]) assert.ok(path.isAbsolute(value))
  assert.ok(!fs.existsSync(privateRoot), 'PRIVATE_ROOT_MUST_BE_NEW')
  assert.match(databaseName, /^edutrack_s7_[a-z0-9_]+_test$/)
  const git = (...args) => execFileSync('git', args, { cwd: runtime }).toString().trim()
  assert.equal(git('rev-parse', 'HEAD'), runtimeSha)
  assert.equal(git('status', '--porcelain'), '')
  const { report: handedReport, packs } = readHandoff(handoff)
  const { readPrivate } = require(path.join(runtime, 'scripts/lib/sprint7-load-evidence.cjs'))
  const { validateDatabase, validateInput, runtimeSources } = require(path.join(runtime, 'scripts/lib/sprint7-official-input.cjs'))
  const runtimeManifest = runtimeSources(runtime)
  assert.equal(runtimeManifest.dirty, false)
  assert.equal(runtimeManifest.sha256, handedReport.runtimeManifestSha256)
  for (const input of packs) validateInput(input.raw, input.rawBytes, input.expected, { productSha: runtimeSha })
  const ownerUrl = validateDatabase(readPrivate(ownerConfig).databaseUrl)
  const { Client, Pool } = require(path.join(runtime, 'backend/node_modules/pg'))
  const client = new Client({ connectionString: ownerUrl.toString(), connectionTimeoutMillis: 5000 })
  let postgresVersion
  await client.connect()
  try {
    postgresVersion = (await client.query('SHOW server_version')).rows[0].server_version
    assert.match(postgresVersion, /^14\./)
    assert.equal((await client.query('SELECT 1 FROM pg_database WHERE datname=$1', [databaseName])).rowCount, 0, 'CHOOSE_NEW_TEST_DATABASE')
    await client.query('CREATE DATABASE ' + quote(databaseName))
  } finally { await client.end() }
  const target = new URL(ownerUrl); target.pathname = '/' + databaseName
  fs.mkdirSync(privateRoot, { mode: 0o700 })
  for (const dir of ['input', 'replay', 'views']) fs.mkdirSync(path.join(privateRoot, dir), { mode: 0o700 })
  const report = { kind: 'AN_ACCEPTED_INPUT_OFFICIAL_MODE_LOCAL_REPLAY', date: '2026-11-25',
    checkoutSha: runtimeSha, runtimeManifestSha256: runtimeManifest.sha256, postgresVersion,
    handedReportSha256: reportSha256, technical: false, wholeSprintAccepted: false,
    acceptance: 'PENDING_UI_PEER_BOUNDARIES_MATRIX_NFR', packs: [] }
  for (const input of packs) {
    const { pack, raw, expected, rawBytes, expectedBytes } = input
    const dir = path.join(privateRoot, 'input', pack.key), output = path.join(privateRoot, 'replay', pack.key)
    fs.mkdirSync(dir, { mode: 0o700 })
    for (const [name, bytes] of [['raw.json', rawBytes], ['expected.json', expectedBytes]]) fs.writeFileSync(path.join(dir, name), bytes, { mode: 0o600, flag: 'wx' })
    const config = path.join(dir, 'config.private.json')
    fs.writeFileSync(config, JSON.stringify({ databaseUrl: target.toString(), rawFile: path.join(dir, 'raw.json'), expectedFile: path.join(dir, 'expected.json') }), { mode: 0o600, flag: 'wx' })
    // Exactly two CLI arguments: no technical mode or derived oracle.
    execFileSync(process.execPath, ['scripts/sprint7-official-qa.cjs', config, output], { cwd: runtime, stdio: 'pipe', timeout: 120000 })
    const comparison = readPrivate(path.join(output, 'comparison.json')), actual = readPrivate(path.join(output, 'actual.private.json'))
    const access = readPrivate(path.join(output, 'access.private.json'))
    assert.equal(comparison.status, 'COMPARISON_PASS'); assert.equal(comparison.technical, false)
    assert.equal(comparison.rawInputSha256, pack.rawSha256); assert.equal(comparison.sourceExpectedSha256, pack.expectedSha256)
    assert.deepEqual(actual.data.api, JSON.parse(input.actualBytes).data.api)
    assert.equal(access.technical, false); assert.equal(access.inventory.length, 16)
    const db = new Pool({ connectionString: validateDatabase(access.databaseUrl).toString(), max: 1,
      options: '-c search_path=' + access.schema + ' -c timezone=UTC -c default_transaction_read_only=on' })
    const sqlChecks = []
    try {
      for (const [table, rows] of Object.entries(raw.tables)) {
        if (!rows.length) continue
        const columns = Object.keys(rows[0])
        const sql = `SELECT count(*)::int AS checked,count(*) FILTER (WHERE a.id IS NULL OR ROW(${columns.map(c => 'a.' + quote(c)).join(',')}) IS DISTINCT FROM ROW(${columns.map(c => 'r.' + quote(c)).join(',')}))::int AS mismatches FROM jsonb_populate_recordset(NULL::${quote(access.schema)}.${quote(table)},$1::jsonb) r LEFT JOIN ${quote(access.schema)}.${quote(table)} a ON a.id=r.id`
        const result = (await db.query(sql, [JSON.stringify(rows)])).rows[0]
        sqlChecks.push({ table, checkedRows: result.checked, checkedColumns: columns.length, mismatches: result.mismatches,
          status: result.checked === rows.length && result.mismatches === 0 ? 'PASS' : 'FAIL' })
      }
      if (pack.key === 'D') {
        const completed = (await db.query('SELECT u.id,count(p.id) FILTER (WHERE p.completed)::int AS completed FROM users u LEFT JOIN lesson_progress p ON p.student_id=u.id WHERE u.role=$1 GROUP BY u.id ORDER BY u.id', ['student'])).rows.map(r => r.completed)
        sqlChecks.push({ id: 'D-COMPLETED-COUNTS', expected: [0, 1, 1, 0, 1, 2], actual: completed,
          status: JSON.stringify(completed) === '[0,1,1,0,1,2]' ? 'PASS' : 'FAIL' })
      }
    } finally { await db.end() }
    report.packs.push({ key: pack.key, rawInputSha256: pack.rawSha256, sourceExpectedSha256: pack.expectedSha256,
      asOf: raw.asOf, counts: comparison.counts, technical: comparison.technical, requestCount: raw.requests.length,
      apiAssertions: expected.cases.filter(c => c.channel === 'api').length, dbAssertions: expected.cases.filter(c => c.channel === 'db').length,
      comparisonCases: comparison.cases, sqlChecks, inventory: comparison.inventory, actualDtoMatchesHandoff: true })
    console.log(pack.key + ': official-mode local API/DB replay PASS')
  }
  report.counts = { pass: report.packs.reduce((n, p) => n + p.counts.pass, 0), fail: report.packs.reduce((n, p) => n + p.counts.fail, 0),
    sqlPass: report.packs.flatMap(p => p.sqlChecks).filter(c => c.status === 'PASS').length,
    sqlFail: report.packs.flatMap(p => p.sqlChecks).filter(c => c.status !== 'PASS').length }
  assert.deepEqual(report.counts, { pass: 298, fail: 0, sqlPass: 28, sqlFail: 0 })
  report.status = 'COMPARISON_PASS'
  fs.writeFileSync(path.join(privateRoot, 'replay/report.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
  const pids = [], pidFile = path.join(privateRoot, 'views/servers.json')
  fs.writeFileSync(pidFile, '[]', { mode: 0o600, flag: 'wx' })
  for (const input of packs) {
    const access = path.join(privateRoot, 'views', input.pack.key + '-ui.private.json')
    const log = fs.openSync(path.join(privateRoot, 'views', input.pack.key + '.log'), 'wx', 0o600)
    const child = spawn(process.execPath, ['scripts/sprint7-official-serve.cjs', path.join(privateRoot, 'replay', input.pack.key, 'access.private.json'), access], { cwd: runtime, detached: true, stdio: ['ignore', log, log] })
    child.unref(); fs.closeSync(log); pids.push(child.pid)
    fs.writeFileSync(pidFile, JSON.stringify(pids), { mode: 0o600 })
    let ready = false
    for (let i = 0; i < 80; i++) {
      if (fs.existsSync(access) && fs.statSync(access).size) { ready = true; break }
      await delay(200)
    }
    assert.ok(ready, 'READ_ONLY_VIEW_NOT_READY_' + input.pack.key)
  }
  fs.writeFileSync(path.join(privateRoot, 'session.json'), JSON.stringify({ runtimeSha, postgresVersion, handedReportSha256: reportSha256,
    technical: false, runtimeManifestSha256: runtimeManifest.sha256, sourceBytesModified: false,
    inputHashes: packs.map(p => ({ key: p.pack.key, rawSha256: hash(p.rawBytes), expectedSha256: hash(p.expectedBytes), asOf: p.raw.asOf })) }, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
  console.log(JSON.stringify({ status: report.status, counts: report.counts, technical: false, wholeSprintAccepted: false }))
}
main().catch(error => { console.error('ACCEPTED_LOCAL_FAILED', error.code || error.name); process.exitCode = 1 })
