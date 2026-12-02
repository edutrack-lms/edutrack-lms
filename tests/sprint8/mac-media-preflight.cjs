// Read-only media component check. Never deploy, seed, change Nginx, or sign release acceptance.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const root = path.resolve(__dirname, '../..')
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const fail = code => { const error = new Error(code); error.code = code; throw error }

function prepareInput(config) {
  if (config?.version !== 1 || config.kind !== 'EDUTRACK_MEDIA_CHECK_INPUT') fail('MEDIA_CONFIG_INVALID')
  if (config.status !== 'APPROVED_MEDIA_INPUT') return null
  if (!config.media?.approvalRef?.trim()) fail('MEDIA_APPROVAL_REFERENCE_REQUIRED')
  if (typeof config.origin !== 'string' || typeof config.media.url !== 'string' || !config.media.url.trim()) fail('MEDIA_URL_INVALID')
  let origin, url
  try { origin = new URL(config.origin); url = new URL(config.media.url, origin) } catch { fail('MEDIA_URL_INVALID') }
  for (const value of [origin, url]) {
    const localHttp = value.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(value.hostname)
    if ((!localHttp && value.protocol !== 'https:') || value.username || value.password) fail('MEDIA_URL_INVALID')
  }
  if (origin.pathname !== '/' || origin.search || origin.hash) fail('MEDIA_ORIGIN_INVALID')
  let decoded
  try { decoded = decodeURIComponent(url.pathname) } catch { fail('MEDIA_URL_INVALID') }
  if (url.origin === origin.origin && decoded.startsWith('/fixtures/')) fail('RELEASE_FIXTURES_BLOCKED')
  if (!/^[a-f0-9]{64}$/.test(config.media.sha256 || '') || !Number.isSafeInteger(config.media.bytes) || config.media.bytes < 1) fail('MEDIA_EXPECTED_BYTES_REQUIRED')
  if (!/^video\/[a-z0-9.+-]+$/.test(config.media.contentType || '')) fail('MEDIA_CONTENT_TYPE_REQUIRED')
  return { origin: origin.origin, url: url.href, expected: config.media }
}

async function readBody(response, expectedBytes, signal) {
  const hash = createHash('sha256'), prefix = [], prefixSize = Math.min(32, expectedBytes)
  let bytes = 0, kept = 0
  for await (const chunk of response.body) {
    if (signal.aborted) fail('MEDIA_TIMEOUT')
    const data = Buffer.from(chunk)
    bytes += data.length
    if (bytes > expectedBytes) fail('MEDIA_BODY_SIZE_MISMATCH')
    hash.update(data)
    if (kept < prefixSize) { const part = data.subarray(0, prefixSize - kept); prefix.push(part); kept += part.length }
  }
  if (bytes !== expectedBytes) fail('MEDIA_BODY_SIZE_MISMATCH')
  return { bytes, sha256: hash.digest('hex'), prefix: Buffer.concat(prefix) }
}

async function checkMedia(config, { timeoutMs = 10000, fetchImpl = fetch } = {}) {
  const report = { kind: 'AN_READ_ONLY_MEDIA_COMPONENT_CHECK', scope: 'BYTES_MIME_RANGE_ONLY',
    macAcceptance: false, releaseAcceptance: false, requests: 0,
    sourceBinding: 'Declared by operator input; not independently verified deployment/image identity',
    requiresAfterPass: ['Reviewed release artifact and actual target binding', 'Browser metadata/play/pause/resume', 'A04/A05/A07 peer'] }
  try {
    const input = prepareInput(config)
    if (!input) return { ...report, status: 'PENDING_APPROVED_MEDIA_INPUT' }
    report.origin = input.origin
    // Do not publish signed URL/query values or approval text. Bind their bytes by hash.
    report.mediaUrlSha256 = sha256(input.url)
    report.approvalReferenceSha256 = sha256(input.expected.approvalRef)
    report.declaredSource = {}
    for (const [key, length] of [['applicationSha', 40], ['toolingSha', 40], ['manifestSha256', 64]]) {
      const value = config.declaredSource?.[key]
      if (value != null) {
        if (!new RegExp('^[a-f0-9]{' + length + '}$').test(value)) fail('MEDIA_DECLARED_SOURCE_INVALID')
        report.declaredSource[key] = value
      }
    }
    report.expected = { bytes: input.expected.bytes, sha256: input.expected.sha256, contentType: input.expected.contentType }
    assert.ok(Number.isInteger(timeoutMs) && timeoutMs >= 1 && timeoutMs <= 60000)
    const fullSignal = AbortSignal.timeout(timeoutMs)
    report.requests++
    const full = await fetchImpl(input.url, { method: 'GET', redirect: 'error', signal: fullSignal })
    if (full.status !== 200) fail('MEDIA_HTTP_STATUS_INVALID')
    if ((full.headers.get('content-type') || '').split(';')[0].trim().toLowerCase() !== input.expected.contentType) {
      await full.body?.cancel(); fail('MEDIA_MIME_MISMATCH')
    }
    const actual = await readBody(full, input.expected.bytes, fullSignal)
    if (actual.sha256 !== input.expected.sha256) fail('MEDIA_SHA256_MISMATCH')
    const end = Math.min(31, input.expected.bytes - 1), rangeSignal = AbortSignal.timeout(timeoutMs)
    report.requests++
    const ranged = await fetchImpl(input.url, { method: 'GET', redirect: 'error', signal: rangeSignal, headers: { Range: 'bytes=0-' + end } })
    if (ranged.status !== 206) { await ranged.body?.cancel(); fail('MEDIA_RANGE_STATUS_INVALID') }
    if ((ranged.headers.get('content-type') || '').split(';')[0].trim().toLowerCase() !== input.expected.contentType) {
      await ranged.body?.cancel(); fail('MEDIA_MIME_MISMATCH')
    }
    if (ranged.headers.get('content-range') !== 'bytes 0-' + end + '/' + input.expected.bytes) {
      await ranged.body?.cancel(); fail('MEDIA_CONTENT_RANGE_MISMATCH')
    }
    const partial = await readBody(ranged, end + 1, rangeSignal)
    if (!partial.prefix.equals(actual.prefix)) fail('MEDIA_RANGE_BYTES_MISMATCH')
    return { ...report, status: 'MEDIA_CHECK_PASS', actual: { bytes: actual.bytes, sha256: actual.sha256, fullStatus: 200,
      rangeStatus: 206, rangeBytes: partial.bytes, rangePrefixMatches: true } }
  } catch (error) {
    return { ...report, status: 'MEDIA_CHECK_FAIL', errorCode: (typeof error.code === 'string' && error.code.startsWith('MEDIA_')) || error.code === 'RELEASE_FIXTURES_BLOCKED'
      ? error.code : ['TimeoutError', 'AbortError'].includes(error.name) ? 'MEDIA_TIMEOUT' : 'MEDIA_REQUEST_OR_INPUT_FAILED' }
  }
}

function readPrivateInput(file) {
  assert.ok(path.isAbsolute(file), 'PRIVATE_CONFIG_ABSOLUTE_PATH_REQUIRED')
  const actual = fs.realpathSync(file), repository = fs.realpathSync(root)
  const inside = path.relative(repository, actual)
  assert.ok(inside !== '' && (inside.startsWith('..' + path.sep) || path.isAbsolute(inside)), 'PRIVATE_CONFIG_OUTSIDE_REPOSITORY_REQUIRED')
  const stat = fs.lstatSync(file)
  assert.ok(stat.isFile() && !stat.isSymbolicLink(), 'PRIVATE_CONFIG_FILE_REQUIRED')
  assert.ok(process.platform === 'win32' || (stat.mode & 0o077) === 0, 'PRIVATE_CONFIG_0600_REQUIRED')
  const bytes = fs.readFileSync(actual)
  assert.ok(bytes.length <= 1024 * 1024, 'PRIVATE_CONFIG_TOO_LARGE')
  return { value: JSON.parse(bytes), sha256: sha256(bytes) }
}

async function main() {
  const [configFile, outputFile] = process.argv.slice(2)
  assert.ok(configFile && outputFile && process.argv.length === 4, 'Usage: node mac-media-preflight.cjs ABS_PRIVATE_CONFIG NEW_REPORT.json')
  const source = readPrivateInput(configFile), output = path.resolve(outputFile)
  assert.ok(!fs.existsSync(output), 'OUTPUT_MUST_BE_NEW')
  const report = await checkMedia(source.value)
  Object.assign(report, { configSha256: source.sha256, runnerSha256: sha256(fs.readFileSync(__filename)) })
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
  console.log(JSON.stringify({ status: report.status, requests: report.requests, errorCode: report.errorCode, macAcceptance: false }))
  process.exitCode = report.status === 'MEDIA_CHECK_PASS' ? 0 : report.status.startsWith('PENDING') ? 2 : 1
}
if (require.main === module) main().catch(() => { console.error('MEDIA_PREFLIGHT_SETUP_FAILED (private values omitted)'); process.exitCode = 1 })
module.exports = { prepareInput, checkMedia, readPrivateInput }
