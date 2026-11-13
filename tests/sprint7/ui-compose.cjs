// Run the three browser flows against Quân's unmodified local Compose stack in WSL 2.
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')
const { isDeepStrictEqual } = require('node:util')
const { checkFlows } = require('./ui-supplemental.cjs')

const composeSha = '9181cff0ed278e1cdac7ad3af04d7c08e2997d09'
const backendSha = '0304f480429265034afaf2c07895f4eab33717dd'
const root = path.resolve(__dirname, '../..')
const routes = ['/analytics/overview', '/analytics/videos', '/analytics/quizzes', '/risk-students']
const flowIds = ['E2E-01', 'E2E-02', 'E2E-03']
const accounts = {
  instructor: 's5.demo.instructor@example.test',
  other: 's7.local.other-instructor@example.test',
  student: 's5.demo.new@example.test',
  admin: 's5.demo.admin@example.test',
}

async function main() {
  const [distro, linuxUser, checkout, privateDir, outputArg, ...extra] = process.argv.slice(2)
  assert.ok(distro && linuxUser && checkout?.startsWith('/') && privateDir?.startsWith('/') && outputArg && !extra.length,
    'Usage: node tests/sprint7/ui-compose.cjs DISTRO LINUX_USER LINUX_CHECKOUT PRIVATE_DIR OUTPUT_DIR')
  const output = path.resolve(outputArg)
  fs.mkdirSync(output, { recursive: true })
  const outputFile = path.join(output, 'checks.json')
  const results = fs.openSync(outputFile, 'wx')
  const linux = (...args) => execFileSync('wsl.exe', [
    '-d', distro, '-u', linuxUser, '--cd', checkout, '--exec', ...args,
  ], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], timeout: 900000 }).trim()
  const launcher = (action, ...args) => linux('node', 'scripts/sprint7-local.cjs', action, privateDir, ...args)
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  const report = {
    environment: 'Docker Compose on WSL 2, isolated PostgreSQL volume and same-origin Nginx',
    uiSha: composeSha, backendCheckoutSha: composeSha, backendProductSha: backendSha,
    runnerBaseSha: git('rev-parse', 'HEAD'),
    runnerSha256: Object.fromEntries(['ui-compose.cjs', 'ui-supplemental.cjs'].map(file =>
      [file, createHash('sha256').update(fs.readFileSync(path.join(__dirname, file))).digest('hex')])),
    fixture: 'S5 technical accounts with newly created course, MP4 and quiz. Official S7 expected pending.',
    checks: [],
  }
  let browser, started = false, stage = 'source', failed = false
  try {
    assert.equal(linux('git', 'rev-parse', 'HEAD'), composeSha)
    assert.equal(linux('git', 'status', '--porcelain'), '')
    assert.equal(linux('git', 'diff', '--name-only', backendSha, 'HEAD', '--',
      'backend', 'migrations', ':(exclude)backend/tests'), '')
    report.node = process.version
    report.wslKernel = linux('uname', '-r')
    report.docker = linux('docker', 'version', '--format', '{{.Server.Version}}')
    report.compose = linux('docker', 'compose', 'version', '--short')

    stage = 'compose-up'
    started = true
    const info = JSON.parse(launcher('up', '--advanced=true').split(/\r?\n/).at(-1))
    assert.equal(info.status, 'UP')
    assert.equal(info.advancedEnabled, true)
    assert.match(info.project, /^edutrack-s7-ac11-[a-f0-9]{8}$/)
    const database = linux('docker', 'ps', '--filter', 'label=com.docker.compose.project=' + info.project,
      '--filter', 'label=com.docker.compose.service=database', '--format', '{{.ID}}')
    assert.match(database, /^[0-9a-f]{12,64}$/)
    report.postgresql = linux('docker', 'exec', database, 'postgres', '--version')
    assert.match(report.postgresql, /\b14\./)
    const origin = new URL(info.origin)
    assert.equal(origin.hostname, '127.0.0.1')
    assert.equal(origin.protocol, 'http:')
    const baseURL = origin.origin
    report.origin = baseURL
    const fetchLocal = (url, init) => fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(20000) })
    assert.equal((await fetchLocal(baseURL + '/health')).status, 200)
    const mediaUrl = baseURL + '/fixtures/lesson-120s.mp4'
    const range = await fetchLocal(mediaUrl, { headers: { Range: 'bytes=0-31' } })
    assert.equal(range.status, 206)
    assert.equal((await range.arrayBuffer()).byteLength, 32)
    const media = await fetchLocal(mediaUrl)
    assert.equal(media.status, 200)
    report.mediaSha256 = createHash('sha256').update(Buffer.from(await media.arrayBuffer())).digest('hex')
    assert.equal(report.mediaSha256, createHash('sha256').update(fs.readFileSync(path.join(root, 'tests/fixtures/lesson-120s.mp4'))).digest('hex'))

    stage = 'browser-flows'
    const password = linux('cat', privateDir + '/demo_password')
    assert.match(password, /^[a-f0-9]{48}$/)
    const tokens = new Map()
    for (const [actor, email] of Object.entries(accounts)) {
      const response = await fetchLocal(baseURL + '/api/v1/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      assert.equal(response.status, 200, 'Login failed for role ' + actor)
      const { accessToken } = await response.json()
      assert.ok(accessToken)
      tokens.set(actor, accessToken)
    }
    const requireTest = createRequire(path.join(root, 'tests/package.json'))
    const { chromium } = requireTest('playwright')
    browser = await chromium.launch({ executablePath: process.env.S7_CHROMIUM_PATH || undefined })
    report.chromium = browser.version()
    await checkFlows({
      env: Object.fromEntries(Object.keys(accounts).map(role => [role, role])),
      baseURL, tokenFor: actor => tokens.get(actor), routes, output, mediaUrl,
      async contextFor(actor) {
        const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 920 } })
        await ctx.route(url => url.origin !== baseURL, route => route.abort())
        await ctx.addInitScript(token => localStorage.setItem('auth-storage',
          JSON.stringify({ state: { token, refreshToken: null }, version: 0 })), tokens.get(actor))
        return ctx
      },
      async prepareVideo(lessonId) {
        const info = JSON.parse(launcher('review-video', lessonId).split(/\r?\n/)[0])
        assert.equal(info.status, 'READY')
        return { status: 'ready' }
      },
      async setAdvanced(enabled) {
        const state = JSON.parse(launcher('up', '--advanced=' + enabled).split(/\r?\n/).at(-1))
        assert.equal(state.advancedEnabled, enabled)
        assert.equal(state.origin, baseURL)
      },
      verify(id, input, expected, actual) {
        const result = isDeepStrictEqual(actual, expected) ? 'PASS' : 'FAIL'
        report.checks.push({ id, input, expected, actual, result })
        assert.deepEqual(actual, expected)
        console.log('PASS', id)
      },
    })
  } catch (error) {
    failed = true
    report.failure = { stage, type: error.name, ...(error.code ? { code: error.code } : {}) }
    // Child errors and HTTP payloads can include private configuration.
    console.error('Compose browser verification stopped at ' + stage + ' (' + error.name + ')')
  } finally {
    try { await browser?.close() } catch { report.browserCleanup = 'FAILED' }
    if (started) {
      try { launcher('down') } catch { report.composeCleanup = 'FAILED' }
    }
    const skip = flowIds.filter(id => !report.checks.some(check => check.id === id))
    report.counts = {
      pass: report.checks.filter(check => check.result === 'PASS').length,
      fail: report.checks.filter(check => check.result === 'FAIL').length,
      skip: skip.length,
    }
    report.notCompleted = skip
    fs.writeFileSync(results, JSON.stringify(report, null, 2) + '\n')
    fs.closeSync(results)
    if (failed || report.browserCleanup || report.composeCleanup) process.exitCode = 1
  }
}

main().catch(() => {
  console.error('Compose browser runner could not start. Check arguments and use a fresh evidence directory.')
  process.exitCode = 1
})
