// Compare PR #163's published expectations with Quân's read-only view using a candidate transcription.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const { createRequire } = require('node:module')
const { pathToFileURL } = require('node:url')
const { isDeepStrictEqual } = require('node:util')

const root = path.resolve(__dirname, '../../..')
const qaSha = 'e2e483f63d26ba4fb8c92b6317c7f8d3f04fc26b'
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const escapePointer = text => String(text).replaceAll('~','~0').replaceAll('/','~1')
const metric = (value, suffix='') => value === null ? 'Chưa có dữ liệu' : value + suffix
const git = (...args) => execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()

function leaves(value, pointer='') {
  if(value===null || typeof value!=='object')return [[pointer,value]]
  const entries=Object.entries(value).flatMap(([key,item])=>leaves(item,pointer+'/'+escapePointer(key)))
  return Array.isArray(value) ? [[pointer+'/length',value.length],...entries] : entries
}
function at(value,pointer) {
  for(const key of pointer.slice(1).split('/').map(k=>k.replaceAll('~1','/').replaceAll('~0','~'))) {
    if(value===null || value===undefined)return undefined
    value=value[key]
  }
  return value
}
function omitted(projection, pointer) {
  const parts = pointer.split('/')
  return (projection.omitted || []).some(pattern => pattern.split('/').every((part, i) => part === '*' || part === parts[i]))
}

async function main() {
  const [inputArg, outputArg, ...options] = process.argv.slice(2)
  assert.ok(inputArg && outputArg,'Usage: node tests/sprint7/official/document-ui.cjs CANDIDATE_INPUT OUTPUT')
  assert.ok(options.every(option=>/^--(?:packs|private-root)=/.test(option)), 'Unknown option')
  const selectedPacks=(options.find(option=>option.startsWith('--packs='))?.slice(8)||'AB,C,D').split(',')
  assert.ok(selectedPacks.length && new Set(selectedPacks).size===selectedPacks.length && selectedPacks.every(pack=>['AB','C','D'].includes(pack)))
  const input=path.resolve(inputArg),output=path.resolve(outputArg)
  assert.ok(!fs.existsSync(output),'Choose a new output directory')
  assert.equal(git('diff','HEAD','--','frontend'),'')
  fs.mkdirSync(output,{recursive:true})
  const linuxRoot='/home/s7an/official-qa'
  const privateRoot=options.find(option=>option.startsWith('--private-root='))?.slice(15)||'/home/s7an/s7-official-20261119'
  assert.match(privateRoot,/^\/home\/s7an\/s7-[a-z0-9-]+$/)
  const linux=(...args)=>execFileSync('wsl.exe',['-d','EduTrack-S7-An-QA','-u','s7an','--cd',linuxRoot,'--exec',...args],
    {encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','pipe'],timeout:30000}).trim()
  assert.equal(linux('git','rev-parse','HEAD'),qaSha)
  assert.equal(linux('git','status','--porcelain'),'')
  const report={comparisonKind:'PR163_DOCUMENT_EXPECTATIONS_WITH_CANDIDATE_RAW_MAPPING',
    officialAcceptance:'PENDING_RAW_MAPPING_PEER_REVIEW',officialPass:0,uiSha:git('rev-parse','HEAD'),
    backendCheckoutSha:qaSha,source:JSON.parse(fs.readFileSync(path.join(input,'manifest.json'))).source,
    selectedPacks,checks:[],readOnlyChecks:[],packs:[]}
  report.runnerSha256=Object.fromEntries(['linh-document-adapter.cjs','aligned-intake.cjs','document-ui.cjs','view-inventory.cjs'].map(file=>[file,sha256(fs.readFileSync(path.join(__dirname,file)))]))
  const record=(channel,dataset,id,expected,actual,status,reason) => report.checks.push({
    channel,dataset,id,expected,...(actual===undefined?{actualMissing:true}:{actual}),status:status||(isDeepStrictEqual(expected,actual)?'PASS':'FAIL'),
    ...(reason?{reason}:{})
  })
  const requireTest=createRequire(path.join(root,'tests/package.json'))
  const {chromium}=requireTest('playwright')
  process.chdir(path.join(root,'frontend'))
  const {preview}=await import(pathToFileURL(require.resolve('vite',{paths:[process.cwd()]})).href)
  let browser
  try {
    browser=await chromium.launch({executablePath:process.env.S7_CHROMIUM_PATH||undefined})
    report.chromium=browser.version()
    for(const pack of selectedPacks) {
      const rawBytes=fs.readFileSync(path.join(input,pack,'raw.json'))
      const projection=JSON.parse(fs.readFileSync(path.join(input,pack,'projection.json')))
      const access=JSON.parse(linux('cat',privateRoot+'/'+pack+'-ui.private.json'))
      const api=JSON.parse(linux('cat',privateRoot+'/'+pack+'-api/actual.private.json'))
      const comparison=JSON.parse(linux('cat',privateRoot+'/'+pack+'-api/comparison.json'))
      assert.equal(access.rawInputSha256,sha256(rawBytes));assert.equal(access.asOf,projection.asOf)
      assert.equal(api.rawInputSha256,access.rawInputSha256);assert.equal(api.asOf,access.asOf)
      assert.equal(comparison.status,'TECHNICAL_FIXTURE_COLLECTED');assert.equal(comparison.counts.pass,0)
      const raw=JSON.parse(rawBytes)
      report.packs.push({pack,rawInputSha256:access.rawInputSha256,asOf:access.asOf,
        source:projection.source,assumptions:projection.assumptions,inventory:comparison.inventory})
      // Candidate rows and projections contain synthetic data. Credentials stay in WSL.
      fs.mkdirSync(path.join(output,pack))
      for(const file of ['raw.json','projection.json'])fs.copyFileSync(path.join(input,pack,file),path.join(output,pack,file))
      const collected=api.data.api
      fs.writeFileSync(path.join(output,pack,'api.json'),JSON.stringify(collected,null,2)+'\n')
      for(const p of projection.projections) {
        assert.equal(collected[p.request].status,200)
        for(const [pointer,expected] of leaves(p.expected)) {
          const pending=omitted(p,pointer)
          record('api',p.dataset,p.request+pointer,expected,pending?undefined:at(collected[p.request].body,pointer),pending?'SKIP':undefined,pending?p.omissionReason:undefined)
        }
      }
      const view=new URL(access.origin)
      assert.equal(view.hostname,'127.0.0.1')
      const mutating=[]
      for(const method of ['POST','PATCH','DELETE']) {
        const response=await fetch(access.origin+'/health',{method,redirect:'error'})
        mutating.push(response.status)
      }
      assert.deepEqual(mutating,[405,405,405])
      const server=await preview({root:path.join(root,'frontend'),preview:{host:'127.0.0.1',port:0,
        proxy:{'/api':{target:access.origin}}}})
      let context
      try {
        const origin='http://127.0.0.1:'+server.httpServer.address().port
        context=await browser.newContext({baseURL:origin,viewport:{width:1440,height:1000}})
        await context.route(url=>url.origin!==origin,route=>route.abort())
        const owner=access.actors.find(actor=>actor.role==='instructor')
        await context.addInitScript(token=>localStorage.setItem('auth-storage',
          JSON.stringify({state:{token,refreshToken:null},version:0})),owner.accessToken)
        const page=await context.newPage();page.setDefaultTimeout(15000)
        await page.goto('/instructor/dashboard')
        for(const p of projection.projections) {
          const req=raw.requests.find(req=>req.id===p.request),expected=p.expected
          await page.getByLabel('Khóa học đã xuất bản').selectOption(req.courseId)
          await page.getByTestId('instructor-analytics-metrics').waitFor()
          const test=id=>page.getByTestId(id)
          if(req.endpoint==='overview') {
            await test('analytics-module-chart').waitFor()
            for(const module of expected.modules) {
              const row=test('analytics-module-chart').getByRole('row',{name:new RegExp(module.title)})
              record('ui',p.dataset,module.moduleId,
                [String(module.requiredLessons),module.completedStudents+' / '+module.eligibleStudents,
                  module.requiredLessons===0?'Module chưa có bài bắt buộc':metric(module.completionRate,'%')],
                await row.locator('td').allTextContents())
            }
            record('ui',p.dataset,'histogram',expected.scoreHistogram.bins.map(bin=>String(bin.count)),
              await test('analytics-score-histogram').locator('tbody td').allTextContents())
          } else if(req.endpoint==='videos') {
            const item=expected.items[0],row=page.locator(`[data-video-id="${item.videoId}"]`)
            await row.waitFor()
            record('ui',p.dataset,'video-row',[metric(item.totalWatchTime,' giây'),
              item.positionSampleSessions+' / '+item.excludedPositionSessions,
              item.completionSessions+' phiên · '+metric(item.videoCompletionRate,'%'),
              '[0, 10)% · '+item.dropOffProxy.count+' phiên · '+item.dropOffProxy.shareOfSample+'% mẫu'],
              (await row.locator('td').allTextContents()).slice(0,4))
            record('ui',p.dataset,'position-bins',item.positionBins.map(bin=>String(bin.count)),
              await test('analytics-position-chart').locator('tbody td').allTextContents())
          } else if(req.endpoint==='quizzes') {
            const item=expected.items[0],row=page.locator(`[data-quiz-id="${item.quizId}"]`)
            await row.waitFor()
            record('ui',p.dataset,'quiz-row',[item.attemptedStudents+' / '+item.eligibleStudents,
              item.submittedStudents+' học viên / '+item.submittedAttempts+' lượt',metric(item.averageScore,' / 100'),
              metric(item.passRate,'%'),metric(item.attemptRate,'%'),'Câu (thứ tự '+item.hardestQuestion.orderIndex+') · '+
                item.hardestQuestion.successRate+'% đúng'+item.hardestQuestion.correctAttempts+' / '+item.hardestQuestion.submittedAttempts+' lượt'],
              await row.locator('td').allTextContents())
          } else {
            await test('risk-students-table').waitFor()
            record('ui',p.dataset,'summary',Object.values(expected.summary).map(String),
              await test('risk-summary').locator('p.font-bold').allTextContents())
            record('ui',p.dataset,'student-order',expected.items.map(item=>item.studentId),
              await test('risk-students-table').locator('tbody tr').evaluateAll(rows=>rows.map(row=>row.dataset.studentId)))
            const labels={HIGH_RISK:'Cảnh báo cao',MODERATE_RISK:'Cảnh báo vừa',ON_TRACK:'Chưa có cảnh báo'}
            for(const [studentIndex,student] of expected.items.entries()) {
              const row=page.locator(`[data-student-id="${student.studentId}"]`)
              await row.waitFor()
              const cells=await row.locator('td').allTextContents()
              record('ui',p.dataset,student.studentId+'-flag-and-score',[labels[student.riskLevel],
                (student.metrics.averageQuizScore===null?'Chưa có bài nộp quiz':metric(student.metrics.averageQuizScore,' / 100'))+
                  student.metrics.submittedQuizCount+' quiz đã nộp'],[cells[0],cells[3]])
              record('ui',p.dataset,student.studentId+'-timestamp',
                [student.enrolledAt,student.metrics.lastActivityAt],
                await row.locator('time').evaluateAll(times=>times.map(time=>time.getAttribute('datetime'))))
              const progress=student.metrics.courseProgress
              const pending=omitted(p,'/items/'+studentIndex+'/metrics/courseProgress')
              record('ui',p.dataset,student.studentId+'-course-progress',
                progress.percent+'% · '+progress.completedLessons+' / '+progress.requiredLessons+' bài bắt buộc',
                cells[4],pending?'SKIP':undefined,pending?p.omissionReason:undefined)
            }
          }
          await page.locator('canvas').first().waitFor()
          await page.evaluate(()=>window.scrollTo(0,0))
          await page.screenshot({path:path.join(output,pack,p.request+'.jpg'),fullPage:true,type:'jpeg',quality:75,animations:'disabled'})
        }
      } finally {
        await context?.close();await server.close()
      }
      const verifier='/mnt/d/my_webside/edutrack-lms/tests/sprint7/official/view-inventory.cjs'
      assert.equal(linux('node',verifier,linuxRoot,privateRoot+'/'+pack+'-api/access.private.json'),'UNCHANGED')
      report.readOnlyChecks.push({pack,mutationStatuses:mutating,inventoryUnchanged:true})
      console.log(pack+': API/UI compared; inventory unchanged')
    }
  } catch(error) {
    report.error={name:error.name,code:error.code||'COLLECTION_ERROR'}
    process.exitCode=1
  } finally {
    await browser?.close()
    report.counts=Object.fromEntries(['api','ui'].map(channel=>[channel,Object.fromEntries(['PASS','FAIL','SKIP'].map(status=>
      [status.toLowerCase(),report.checks.filter(check=>check.channel===channel&&check.status===status).length]))]))
    report.collectionComplete=!report.error && report.readOnlyChecks.length===selectedPacks.length
    if(report.counts.api.fail || report.counts.ui.fail)process.exitCode=1
    fs.writeFileSync(path.join(output,'comparison.json'),JSON.stringify(report,null,2)+'\n')
    console.log(JSON.stringify(report.counts))
  }
}
main().catch(error=>{console.error(error.message);process.exitCode=1})
