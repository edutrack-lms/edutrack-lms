// Candidate conversion of PR #163's prose and JSON. Peer review of generated rows is pending.
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const sourceSha = '7ff15d18e57330a5bd243fad537845dd5027a583'
const sourcePath = 'docs/sprint7-ground-truth.md'
const root = path.resolve(__dirname, '../../..')
const digest = bytes => createHash('sha256').update(bytes).digest('hex')

function convert(output) {
  assert.ok(path.isAbsolute(output) && !fs.existsSync(output), 'Choose a new absolute output directory')
  const document = execFileSync('git', ['show', sourceSha + ':' + sourcePath], { cwd: root })
  const text = document.toString('utf8')
  const payloads = [...text.matchAll(/```json\s*([\s\S]*?)```/g)].map(match => JSON.parse(match[1]))
  assert.equal(payloads.length, 5)
  fs.mkdirSync(output, { recursive: true, mode: 0o700 })
  fs.writeFileSync(path.join(output, 'source.md'), document, { flag: 'wx', mode: 0o600 })
  const known = Object.fromEntries([...text.matchAll(/\|[^\n]*`([a-z0-9_]+)`\s*\|\s*`([a-f0-9-]{36})`/g)]
    .map(match => [match[1], match[2]]))
  known.mod_a1 = payloads[0].modules[0].moduleId
  known.mod_a2 = payloads[0].modules[1].moduleId
  for (const [i, module] of payloads[1].modules.entries()) known['mod_b' + (i + 1)] = module.moduleId
  known.les_c_v1 = payloads[2].items[0].lessonId
  known.les_c_q1 = payloads[3].items[0].lessonId
  known.question_c2 = payloads[3].items[0].hardestQuestion.questionId
  const source = { sha: sourceSha, path: sourcePath, documentSha256: digest(document), conversion: 'CANDIDATE_REQUIRES_LINH_REVIEW' }
  const defaultAt = '2026-10-01T00:00:00.000Z'
  const packs = []

  for (const [key, expectedPayloads] of [['AB', payloads.slice(0,2)], ['C', payloads.slice(2,4)], ['D', payloads.slice(4)]]) {
    const aliases = {}
    function id(alias) {
      if (!aliases[alias]) {
        const bytes = createHash('sha256').update('an-pr163-candidate:' + alias).digest('hex').slice(0,32).split('')
        bytes[12] = '4'; bytes[16] = '8'
        const hex = bytes.join('')
        aliases[alias] = known[alias] || [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-')
      }
      return aliases[alias]
    }
    const tables = {}
    const put = (table, row) => { (tables[table] ??= []).push(row); return row.id }
    const owner = id('usr_instructor_01')
    function user(alias, name = alias, role = 'student') {
      return put('users', { id: id(alias), name, role, status: 'active', email: alias + '@intake.example.test',
        password_hash: 'synthetic-unused', created_at: defaultAt })
    }
    user('usr_instructor_01', 'Linh fixture instructor', 'instructor')
    function course(alias) {
      return put('courses', { id: id(alias), instructor_id: owner, title: alias, status: 'published', created_at: defaultAt })
    }
    function module(alias, courseId, title, order) {
      return put('modules', { id: id(alias), course_id: courseId, title, order_index: order })
    }
    function lesson(alias, moduleId, type, order, required = true, title = alias) {
      return put('lessons', { id: id(alias), module_id: moduleId, title, type, required, order_index: order })
    }
    function quiz(alias, lessonId) {
      return put('quizzes', { id: id(alias), lesson_id: lessonId, title: alias, max_attempts: 20, status: 'published' })
    }
    function enroll(alias, courseId, student, status = 'active', at = defaultAt) {
      put('enrollments', { id: id(alias), course_id: courseId, student_id: student, status, enrolled_at: at })
    }
    function progress(alias, student, lessonId, completed, at = defaultAt) {
      put('lesson_progress', { id: id(alias), student_id: student, lesson_id: lessonId,
        percent: completed ? 100 : 0, completed, updated_at: at, last_position: 0 })
    }
    function submit(alias, quizId, student, attempt, score) {
      return put('submissions', { id: id(alias), quiz_id: quizId, student_id: student, attempt_no: attempt,
        score, status: 'submitted', submitted_at: defaultAt })
    }
    const requests = []
    function request(dataset, endpoint, courseId) {
      const requestId = dataset + '-' + endpoint.toUpperCase()
      requests.push({ id: requestId, dataset, endpoint, courseId, actorId: owner, query: [] })
      return requestId
    }
    const projections = []
    const assumptions = ['Unspecified UUIDs are deterministic candidate aliases, not UUIDs supplied by Linh.',
      'Non-business timestamps and synthetic identity metadata are explicit adapter defaults.']
    if (key === 'AB') {
      const a = course('crs_s7_empty')
      for (const [i, expected] of payloads[0].modules.entries()) {
        const m = module('mod_a' + (i+1), a, expected.title, expected.orderIndex)
        lesson('les_a' + (i+1) + '_video', m, 'video', 0, i === 0)
        if (i === 0) quiz('quiz_a1', lesson('les_a1_quiz', m, 'quiz', 1))
      }
      const b = course('crs_s7_boundary')
      const modules = payloads[1].modules.map((m,i) => module('mod_b'+(i+1),b,m.title,m.orderIndex))
      const v = lesson('les_b1_video',modules[0],'video',0)
      const ql1 = lesson('les_b1_quiz',modules[0],'quiz',1)
      lesson('les_b2_video',modules[1],'video',0,false)
      const ql2 = lesson('les_b3_quiz',modules[2],'quiz',0)
      const ql3 = lesson('les_b3_quiz3',modules[2],'quiz',1,false)
      const quizzes = [quiz('quiz_b1',ql1),quiz('quiz_b2',ql2),quiz('quiz_b3',ql3)]
      const students = Array.from({length:5},(_,i) => user('std_b0'+(i+1)))
      for (const [i, student] of students.entries()) {
        enroll('enroll_b'+i,b,student,i===4?'dropped':i===3?'completed':'active')
        for (const l of [v,ql1,ql2]) {
          const complete = l === ql2 || i===0 || i>=3 || i===1 && l===v
          progress('prog_b'+i+'_'+l,student,l,complete)
        }
      }
      const pairs = [[2,0,0],[2,1,19.99],[1,0,20],[1,1,39.99],[0,0,40],[0,1,59.99],
        [3,0,40],[3,0,60],[3,1,79.99],[0,2,80],[1,2,100],[4,0,100]]
      for (const [i,[student,q,score]] of pairs.entries())
        submit('sub_b'+i,quizzes[q],students[student],i===7?2:1,score)
      projections.push({ request:request('S7-A','overview',a),dataset:'S7-A',expected:payloads[0] },
        { request:request('S7-B','overview',b),dataset:'S7-B',expected:payloads[1] })
      assumptions.push('Quiz 3 placement is missing. Candidate uses an optional lesson in Module B3 to preserve declared required counts.',
        'std_b02 completed only the video in Module B1. The source does not identify which of the two lessons was completed.',
        'The 59.995 raw-grade scenario is prose only and has no concrete raw answers. It remains untested by this pack.')
    }
    if (key === 'C') {
      const c = course('crs_s7_videoquiz'), m = module('mod_c1',c,'Module C',1)
      const vl = lesson('les_c_v1',m,'video',1,true,payloads[2].items[0].title)
      const ql = lesson('les_c_q1',m,'quiz',2,true,payloads[3].items[0].title)
      const video = put('video_assets',{id:id('vid_c1'),lesson_id:vl,storage_url:'https://example.test/fixture-c',duration:600,status:'ready'})
      const quizId = quiz('quiz_c1',ql)
      const students = Array.from({length:5},(_,i)=>user('std_c'+(i+1)))
      students.forEach((student,i)=>enroll('enroll_c'+i,c,student,i===4?'dropped':'active'))
      for (const [i,[student,watch,position]] of [[0,100,30],[0,100,50],[1,100,90],[2,100,100],[3,540,540],[3,0,0],[4,500,550]].entries())
        put('watch_sessions',{id:id('watch_c'+i),student_id:students[student],video_id:video,started_at:defaultAt,
          tracking_started_at:defaultAt,session_watch_seconds:watch,max_position:position})
      const questions = [1,2].map(i=>put('questions',{id:id('question_c'+i),quiz_id:quizId,text:'Question C'+i,type:i===1?'single':'multiple',points:50,order_index:i}))
      for (const [i,[student,attempt,awards]] of [[0,1,[50,0]],[0,2,[50,50]],[1,1,[0,null]],[2,1,[50,0]]].entries()) {
        const submission = submit('sub_c'+i,quizId,students[student],attempt,awards.reduce((n,x)=>n+(x??0),0))
        awards.forEach((award,q)=>{if(award!==null)put('answers',{id:id('answer_c'+i+'_'+q),submission_id:submission,question_id:questions[q],awarded_points:award})})
      }
      projections.push({request:request('S7-C','videos',c),dataset:'S7-C',expected:payloads[2]},
        {request:request('S7-C','quizzes',c),dataset:'S7-C',expected:payloads[3]})
      assumptions.push('The source gives no tracking_started_at values. All seven sessions are explicitly marked tracked for this candidate.',
        'Selected option UUIDs are absent. Awarded points are transcribed from the raw prose. This does not exercise grading.')
    }
    if (key === 'D') {
      const d = course('crs_s7_risk'), m = module('mod_d1',d,'Module D',1)
      const vl = lesson('les_d_video',m,'video',0)
      const quizzes = [1,2].map(i=>quiz('quiz_d'+i,lesson('les_d_quiz'+i,m,'quiz',i,false)))
      const activity = ['2026-11-01T00:00:00.000Z','2026-11-05T12:00:00.000Z','2026-11-16T12:00:00.000Z',null,'2026-11-17T12:00:00.000Z','2026-10-20T00:00:00.000Z']
      const scores = [[30,40],[80,90],[49.99,50],[40],[],[100]]
      for (let i=0;i<6;i++) {
        const student = user('std_d'+(i+1),payloads[4].items[i]?.name || 'Completed D6')
        enroll('enroll_d'+i,d,student,i===5?'completed':'active',i===3?'2026-11-11T12:00:00.000Z':i===5?'2026-09-01T00:00:00.000Z':defaultAt)
        if(activity[i]) progress('progress_d'+i,student,vl,false,activity[i])
        scores[i].forEach((score,q)=>submit('sub_d'+i+'_'+q,quizzes[q],student,1,score))
      }
      projections.push({request:request('S7-D','risk',d),dataset:'S7-D',expected:payloads[4],
        omitted:['/items/*/metrics/courseProgress'],omissionReason:'Required lesson structure and completion rows are absent from raw prose.'})
      assumptions.push('D required-lesson structure and completed progress rows are missing. Candidate stores only stated video activity and scores.',
        'All courseProgress assertions for S7-D are excluded pending raw rows from Linh. No values are copied from expected to seed progress.')
    }
    const raw = {version:1,kind:'SPRINT7_RAW_ROWS',author:'Linh PR163 prose, candidate transcription by An',
      independentFromImplementation:false,asOf:expectedPayloads[0].generatedAt,
      datasets:key==='AB'?['S7-A','S7-B']:['S7-'+key],tables,requests}
    const rawBytes=Buffer.from(JSON.stringify(raw,null,2)+'\n')
    const dir=path.join(output,key);fs.mkdirSync(dir,{mode:0o700})
    fs.writeFileSync(path.join(dir,'raw.json'),rawBytes,{mode:0o600})
    fs.writeFileSync(path.join(dir,'projection.json'),JSON.stringify({source,rawInputSha256:digest(rawBytes),
      asOf:raw.asOf,aliases,assumptions,projections},null,2)+'\n',{mode:0o600})
    packs.push({pack:key,rawInputSha256:digest(rawBytes),asOf:raw.asOf,datasets:raw.datasets,assumptions})
  }
  const manifest={source,packs}
  fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o600})
  return manifest
}

if(require.main===module)console.log(JSON.stringify(convert(path.resolve(process.argv[2])),null,2))
module.exports={convert}
