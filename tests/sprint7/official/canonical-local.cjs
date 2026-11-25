// Linux: replay exact canonical files on a new local test database and start read-only views.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync, spawn } = require('node:child_process')
const { createHash } = require('node:crypto')
const { setTimeout: delay } = require('node:timers/promises')
const runtimeSha = '7a27daa6b7ca6c1b5bfce26efc7b0c5ea8c37c86'
const canonicalPath = 'sprint7-quan-closeout-followup-20261124/canonical-inputs.json'
const hash = bytes => createHash('sha256').update(bytes).digest('hex')

async function main() {
  process.umask(0o077)
  const [runtime, handoff, privateRoot, ownerConfig, databaseName] = process.argv.slice(2)
  assert.equal(process.argv.length, 7, 'Usage: node canonical-local.cjs RUNTIME HANDOFF NEW_PRIVATE_ROOT OWNER_CONFIG NEW_TEST_DATABASE')
  for (const directory of [runtime, handoff, privateRoot]) assert.ok(path.isAbsolute(directory))
  assert.ok(!fs.existsSync(privateRoot), 'PRIVATE_OUTPUT_MUST_BE_NEW')
  assert.ok(!privateRoot.startsWith(runtime + path.sep))
  assert.match(databaseName, /^edutrack_s7_[a-z0-9_]+_test$/)
  const git = (...args) => execFileSync('git', args, { cwd: runtime }).toString('utf8').trim()
  assert.equal(git('rev-parse', 'HEAD'), runtimeSha)
  assert.equal(git('status', '--porcelain'), '')
  const { readPrivate } = require(path.join(runtime, 'scripts/lib/sprint7-load-evidence.cjs'))
  const { validateDatabase } = require(path.join(runtime, 'scripts/lib/sprint7-official-input.cjs'))
  const owner = readPrivate(ownerConfig), ownerUrl = validateDatabase(owner.databaseUrl)
  const canonicalBytes = fs.readFileSync(path.join(handoff, canonicalPath))
  assert.deepEqual(canonicalBytes, execFileSync('git', ['show', runtimeSha + ':docs/evidence/' + canonicalPath], { cwd: runtime }))
  const canonical = JSON.parse(canonicalBytes)
  const inputs = canonical.packs.map(pack => {
    const captured = {}
    for (const kind of ['raw', 'expected']) {
      assert.ok(pack[kind + 'Path'].startsWith('docs/evidence/'))
      const relative = pack[kind + 'Path'].slice('docs/evidence/'.length)
      const bytes = fs.readFileSync(path.join(handoff, relative))
      assert.equal(hash(bytes), pack[kind + 'Sha256'])
      assert.deepEqual(bytes, execFileSync('git', ['show', runtimeSha + ':' + pack[kind + 'Path']], { cwd: runtime }))
      captured[kind] = bytes
    }
    assert.equal(JSON.parse(captured.raw).asOf, pack.asOf)
    assert.equal(JSON.parse(captured.expected).rawInputSha256, pack.rawSha256)
    return { key: pack.key, ...captured }
  })
  const { Client } = require(path.join(runtime, 'backend/node_modules/pg'))
  const client = new Client({ connectionString: ownerUrl.toString(), connectionTimeoutMillis: 5000 })
  let postgresVersion
  await client.connect()
  try {
    postgresVersion = (await client.query('SHOW server_version')).rows[0].server_version
    assert.match(postgresVersion, /^14\./)
    assert.equal((await client.query('SELECT 1 FROM pg_database WHERE datname=$1', [databaseName])).rowCount, 0, 'DATABASE_ALREADY_EXISTS_CHOOSE_NEW_NAME')
    await client.query('CREATE DATABASE "' + databaseName + '"')
  } finally { await client.end() }
  const target = new URL(ownerUrl)
  target.pathname = '/' + databaseName
  fs.mkdirSync(privateRoot, { mode: 0o700 })
  fs.mkdirSync(path.join(privateRoot, 'input'), { mode: 0o700 })
  fs.mkdirSync(path.join(privateRoot, 'views'), { mode: 0o700 })
  for (const pack of inputs) {
    const dir = path.join(privateRoot, 'input', pack.key)
    fs.mkdirSync(dir, { mode: 0o700 })
    for (const kind of ['raw', 'expected']) fs.writeFileSync(path.join(dir, kind + '.json'), pack[kind], { mode: 0o600, flag: 'wx' })
    fs.writeFileSync(path.join(dir, 'config.private.json'), JSON.stringify({ databaseUrl: target.toString(),
      rawFile: path.join(dir, 'raw.json'), expectedFile: path.join(dir, 'expected.json') }), { mode: 0o600, flag: 'wx' })
  }
  const replay = path.join(privateRoot, 'replay')
  execFileSync(process.execPath, ['tests/sprint7/official/merged-source-check.cjs', path.join(privateRoot, 'input'), replay],
    { cwd: runtime, stdio: 'pipe', timeout: 180000 })
  const report = JSON.parse(fs.readFileSync(path.join(replay, 'report.json')))
  assert.equal(report.status, 'SOURCE_COMPARISON_PASS')
  assert.equal(report.officialPass, 0)
  const pids = [], pidFile = path.join(privateRoot, 'views/servers.json')
  fs.writeFileSync(pidFile, '[]', { mode: 0o600, flag: 'wx' })
  for (const pack of inputs) {
    const access = path.join(privateRoot, 'views', pack.key + '-ui.private.json')
    const log = fs.openSync(path.join(privateRoot, 'views', pack.key + '.log'), 'wx', 0o600)
    const child = spawn(process.execPath, ['scripts/sprint7-official-serve.cjs', path.join(replay, pack.key, 'access.private.json'), access],
      { cwd: runtime, detached: true, stdio: ['ignore', log, log] })
    pids.push(child.pid); child.unref(); fs.closeSync(log)
    fs.writeFileSync(pidFile, JSON.stringify(pids), { mode: 0o600 })
    let ready = false
    for (let i = 0; i < 80; i++) {
      if (fs.existsSync(access) && fs.statSync(access).size > 0) { ready = true; break }
      await delay(200)
    }
    assert.ok(ready, 'READ_ONLY_VIEW_NOT_READY_' + pack.key)
    console.log(pack.key + ': canonical replay and read-only view ready; Pending official workflow')
  }
  fs.writeFileSync(path.join(privateRoot, 'session.json'), JSON.stringify({ runtimeSha, runtimeRoot: runtime,
    canonicalManifestSha256: hash(canonicalBytes), postgresVersion, databaseName, sourceAcceptance: 'PENDING_OFFICIAL_WORKFLOW', officialPass: 0,
    packs: canonical.packs.map(p => ({ key: p.key, rawSha256: p.rawSha256, expectedSha256: p.expectedSha256, asOf: p.asOf })) }, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
  console.log(JSON.stringify({ status: report.status, counts: report.counts, officialPass: 0, postgresVersion }))
}
if (require.main === module) main().catch(error => { console.error('CANONICAL_LOCAL_FAILED', error.code || error.name); process.exitCode = 1 })
