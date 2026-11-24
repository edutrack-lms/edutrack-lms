const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const root = path.resolve(__dirname, '../..'), dist = path.join(root, 'frontend/dist')
const hash = b => createHash('sha256').update(b).digest('hex')
const output = path.resolve(process.argv[2])
assert.ok(process.argv[2] && !fs.existsSync(output), 'Choose a new JSON output')
const manifestBytes = fs.readFileSync(path.join(dist, '.vite/manifest.json'))
const manifest = JSON.parse(manifestBytes)
function closure(keys) {
  const seen = new Set(), files = new Set()
  function visit(key) {
    if (seen.has(key)) return
    seen.add(key)
    const module = manifest[key]
    assert.ok(module, 'Unknown build manifest key')
    files.add(module.file)
    for (const css of module.css || []) files.add(css)
    for (const dependency of module.imports || []) visit(dependency)
  }
  keys.forEach(visit)
  return [...files].sort()
}
function measure(files) {
  const assets = files.map(file => {
    assert.ok(file.startsWith('assets/') && !file.includes('..'))
    const bytes = fs.readFileSync(path.join(dist, file))
    return { path: file, bytes: bytes.length, gzipBytes: zlib.gzipSync(bytes).length, sha256: hash(bytes) }
  })
  return { assets, javascriptBytes: assets.filter(a => a.path.endsWith('.js')).reduce((n, a) => n + a.bytes, 0),
    javascriptGzipBytes: assets.filter(a => a.path.endsWith('.js')).reduce((n, a) => n + a.gzipBytes, 0),
    allAssetsGzipBytes: assets.reduce((n, a) => n + a.gzipBytes, 0) }
}
const entry = manifest['index.html']
const entryOnly = measure([entry.file])
const initialCatalog = measure(closure(['index.html', 'src/pages/courses/CourseCatalog.tsx']))
const everyJs = measure([...new Set(Object.values(manifest).map(m => m.file).filter(f => f.endsWith('.js')))])
const baseline = process.argv[3] ? JSON.parse(fs.readFileSync(path.resolve(process.argv[3]))) : null
if (baseline) assert.equal(baseline.frontendDiffVsMergedMain, '')
const sources = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', 'frontend'], { cwd: root }).toString('utf8')
  .split('\0').filter(Boolean).sort().map(file => {
    const bytes = fs.readFileSync(path.join(root, file))
    return { path: file, bytes: bytes.length, sha256: hash(bytes) }
  })
const beforeJs = baseline?.assets.filter(a => a.path.endsWith('.js')).reduce((n, a) => n + a.bytes, 0)
const report = { scope: 'OFFLINE_BUILD_ARTIFACT_SIZE', checkoutSha: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  frontendWorkingTreeDirty: !!execFileSync('git', ['status', '--porcelain', '--', 'frontend'], { cwd: root, encoding: 'utf8' }).trim(),
  frontendSourceManifest: sources, frontendSourceManifestSha256: hash(JSON.stringify(sources)),
  viteManifestSha256: hash(manifestBytes), htmlSha256: hash(fs.readFileSync(path.join(dist, 'index.html'))),
  entryModule: entryOnly.assets[0], initialCatalog, javascriptChunks: everyJs.assets,
  largestJavascriptChunkBytes: Math.max(...everyJs.assets.map(a => a.bytes)),
  baseline, entryModuleReductionPercent: beforeJs ? Number(((1 - entryOnly.javascriptBytes / beforeJs) * 100).toFixed(2)) : null,
  nfr06: { thresholdGzipBytes: 2 * 1024 * 1024, initialRoute: '/courses', javascriptGzipBytes: initialCatalog.javascriptGzipBytes,
    withinArtifactBudget: initialCatalog.javascriptGzipBytes <= 2 * 1024 * 1024,
    transportCompressionMeasured: false, limitations: 'Gzip size of emitted assets, not network timing, API performance or production wire-compression evidence.' },
  runnerSha256: hash(fs.readFileSync(__filename)) }
fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify({ entryModule: report.entryModule, initialCatalogGzip: initialCatalog.javascriptGzipBytes,
  reductionPercent: report.entryModuleReductionPercent, maxChunk: report.largestJavascriptChunkBytes, nfr06: report.nfr06 }))
