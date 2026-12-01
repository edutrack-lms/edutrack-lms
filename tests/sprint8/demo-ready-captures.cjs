// Supplementary read-only screenshots after lazy chart loading; not a new acceptance run.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process'), { createHash } = require('node:crypto'), { createRequire } = require('node:module')
const root = path.resolve(__dirname, '../..'), directory = path.resolve(process.argv[2] || '')
const report = JSON.parse(fs.readFileSync(path.join(directory, 'checks.json')))
const runtime = '/home/s7an/s8-demo-candidate-20261201', privateDir = '/home/s7an/s8-an-demo-20261201'
const linux = (...args) => execFileSync('wsl.exe', ['-d', 'EduTrack-S7-An-QA', '-u', 's7an', '--cd', runtime, '--exec', ...args], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }).trim()
async function main() {
  assert.equal(linux('git', 'rev-parse', 'HEAD'), report.applicationSha)
  const password = linux('cat', privateDir + '/demo_password')
  const { chromium } = createRequire(path.join(root, 'tests/package.json'))('playwright')
  const browser = await chromium.launch({ executablePath: process.env.S7_CHROMIUM_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' })
  const captures = []
  try {
    for (const actor of ['instructor', 'admin']) for (const width of [375, 1440]) {
      const context = await browser.newContext({ baseURL: report.origin, viewport: { width, height: 950 } })
      try {
        await context.route(url => url.origin !== report.origin, route => route.abort())
        const page = await context.newPage()
        await page.goto('/login')
        await page.getByLabel('Địa chỉ Email', { exact: true }).fill(report.accounts[actor].email)
        await page.getByLabel('Mật khẩu', { exact: true }).fill(password)
        await page.getByRole('button', { name: 'Đăng nhập hệ thống' }).click()
        await page.waitForURL('**/' + actor + '/dashboard')
        await page.getByLabel('Khóa học đã xuất bản').selectOption(report.fixture.courseId)
        await page.getByTestId('risk-students-table').waitFor()
        await page.getByText('Đang tải biểu đồ; số liệu có trong bảng bên dưới.', { exact: true }).waitFor({ state: 'hidden' })
        await page.locator('canvas').first().waitFor({ state: 'visible' })
        await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1)
        await page.waitForTimeout(350) // Finish chart entrance animation before the still capture.
        const filename = 'ready-' + actor + '-' + width + '.jpg'
        assert.ok(!fs.existsSync(path.join(directory, filename)))
        await page.screenshot({ path: path.join(directory, filename), fullPage: true, type: 'jpeg', quality: 70, animations: 'disabled' })
        captures.push({ filename, route: '/' + actor + '/dashboard', role: actor, width, applicationSha: report.applicationSha, courseId: report.fixture.courseId, lazyChartReady: true })
      } finally { await context.close() }
    }
  } finally { await browser.close() }
  fs.writeFileSync(path.join(directory, 'ready-captures.json'), JSON.stringify({ scope: 'SUPPLEMENTARY_CAPTURES_ONLY_SAME_LOCAL_CANDIDATE',
    runnerSha256: createHash('sha256').update(fs.readFileSync(__filename)).digest('hex'), acceptanceChecksAdded: 0,
    replacesOldScreenshots: false, macAcceptance: false, captures }, null, 2) + '\n', { flag: 'wx' })
  console.log(JSON.stringify({ readyCaptures: captures.length, acceptanceChecksAdded: 0 }))
}
main().catch(() => { console.error('READY_CAPTURE_FAILED (private details omitted)'); process.exitCode = 1 })
