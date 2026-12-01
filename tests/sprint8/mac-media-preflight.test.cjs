// Synthetic loopback transport controls, not approved media/MP4 playback or Mac acceptance.
const test = require('node:test'), assert = require('node:assert/strict')
const http = require('node:http'), { createHash } = require('node:crypto'), path = require('node:path')
const { checkMedia, readPrivateInput } = require('./mac-media-preflight.cjs')
const payload = Buffer.from('synthetic control bytes; not an actual video; '.repeat(4))
const digest = b => createHash('sha256').update(b).digest('hex')

async function fixture(t, behavior = {}) {
  const hits = []
  const server = http.createServer((req, res) => {
    hits.push({ method: req.method, range: req.headers.range || null })
    if (behavior.redirect) { res.writeHead(302, { Location: '/redirect-target' }); return res.end() }
    const ranged = !!req.headers.range
    const bytes = ranged ? payload.subarray(0, 32) : payload
    res.writeHead(ranged ? behavior.rangeStatus || 206 : 200, {
      'Content-Type': (ranged && behavior.rangeMime) || behavior.mime || 'video/mp4',
      ...(ranged ? { 'Content-Range': behavior.contentRange || 'bytes 0-31/' + payload.length } : {}) })
    if ((behavior.stallFull && !ranged) || (behavior.stallRange && ranged)) { res.write(bytes.subarray(0, 1)); return }
    res.end(ranged && behavior.wrongPrefix ? Buffer.alloc(32, 1) : bytes)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) })
  const origin = 'http://127.0.0.1:' + server.address().port
  return { hits, config: { version: 1, kind: 'EDUTRACK_MEDIA_CHECK_INPUT', status: 'APPROVED_MEDIA_INPUT', origin,
    media: { url: origin + '/approved-demo.mp4?signature=PRIVATE_SYNTHETIC_QUERY', bytes: payload.length, sha256: digest(payload), contentType: 'video/mp4', approvalRef: 'synthetic control approval only' } } }
}
test('pending template makes zero network requests', async () => {
  let calls = 0
  const result = await checkMedia({ version: 1, kind: 'EDUTRACK_MEDIA_CHECK_INPUT', status: 'PENDING_INPUTS' }, { fetchImpl: () => { calls++ } })
  assert.equal(result.status, 'PENDING_APPROVED_MEDIA_INPUT'); assert.equal(calls, 0)
})
for (const url of ['/fixtures/lesson-120s.mp4', '/%66ixtures/lesson-120s.mp4']) test('release same-origin fixture path refused: ' + url, async t => {
  const f = await fixture(t); f.config.media.url = url
  const r = await checkMedia(f.config)
  assert.equal(r.errorCode, 'RELEASE_FIXTURES_BLOCKED'); assert.equal(f.hits.length, 0)
})
test('approved expected checksum/size and real 206 prefix pass without leaking URL query', async t => {
  const f = await fixture(t), result = await checkMedia(f.config)
  assert.equal(result.status, 'MEDIA_CHECK_PASS'); assert.equal(result.actual.rangeBytes, 32)
  assert.deepEqual(f.hits.map(h => h.method), ['GET', 'GET'])
  assert.equal(JSON.stringify(result).includes('PRIVATE_SYNTHETIC_QUERY'), false)
  assert.equal(result.macAcceptance, false); assert.equal(result.releaseAcceptance, false)
})
test('unrecognized operator metadata is never copied into public report', async t => {
  const f = await fixture(t)
  f.config.declaredSource = { applicationSha: 'a'.repeat(40), privateToken: 'PRIVATE_METADATA_SECRET' }
  const r = await checkMedia(f.config)
  assert.equal(r.status, 'MEDIA_CHECK_PASS')
  assert.equal(JSON.stringify(r).includes('PRIVATE_METADATA_SECRET'), false)
  assert.deepEqual(r.declaredSource, { applicationSha: 'a'.repeat(40) })
})
test('approval reference required before HTTP', async t => {
  const f = await fixture(t); f.config.media.approvalRef = null
  const r = await checkMedia(f.config)
  assert.equal(r.errorCode, 'MEDIA_APPROVAL_REFERENCE_REQUIRED'); assert.equal(f.hits.length, 0)
})
for (const [name, change, code] of [
  ['checksum', c => { c.media.sha256 = '0'.repeat(64) }, 'MEDIA_SHA256_MISMATCH'],
  ['size', c => { c.media.bytes++ }, 'MEDIA_BODY_SIZE_MISMATCH'],
]) test('wrong ' + name + ' is a failure, not a partial pass', async t => {
  const f = await fixture(t); change(f.config)
  const r = await checkMedia(f.config)
  assert.equal(r.status, 'MEDIA_CHECK_FAIL'); assert.equal(r.errorCode, code)
})
for (const [name, behavior, code] of [
  ['SPA HTML response', { mime: 'text/html' }, 'MEDIA_MIME_MISMATCH'],
  ['wrong Range MIME', { rangeMime: 'text/html' }, 'MEDIA_MIME_MISMATCH'],
  ['ignored Range', { rangeStatus: 200 }, 'MEDIA_RANGE_STATUS_INVALID'],
  ['wrong Content-Range', { contentRange: 'bytes 0-31/999' }, 'MEDIA_CONTENT_RANGE_MISMATCH'],
  ['wrong range bytes', { wrongPrefix: true }, 'MEDIA_RANGE_BYTES_MISMATCH'],
  ['redirect', { redirect: true }, 'MEDIA_REQUEST_OR_INPUT_FAILED'],
]) test(name + ' is rejected', async t => {
  const f = await fixture(t, behavior), r = await checkMedia(f.config)
  assert.equal(r.status, 'MEDIA_CHECK_FAIL'); assert.equal(r.errorCode, code)
})
for (const [name, behavior] of [['full', { stallFull: true }], ['range', { stallRange: true }]]) test('deadline covers ' + name + ' response body, not only headers', async t => {
  const f = await fixture(t, behavior), r = await checkMedia(f.config, { timeoutMs: 150 })
  assert.equal(r.status, 'MEDIA_CHECK_FAIL'); assert.equal(r.errorCode, 'MEDIA_TIMEOUT')
})
test('private config path cannot point into repository', () => {
  assert.throws(() => readPrivateInput(path.resolve(__dirname, '../..', 'frontend/package.json')), /PRIVATE_CONFIG_OUTSIDE_REPOSITORY_REQUIRED/)
})
