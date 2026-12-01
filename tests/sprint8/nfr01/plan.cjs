'use strict';
const {createHash}=require('node:crypto');
const {buildDataset,uuid}=require('../../sprint7/load/dataset.cjs');
const SEED='s8-nfr01-v1', AS_OF='2026-11-25T00:00:00.000Z';
const CONCURRENCY=500, WARMUP_WAVES=1, MEASURED_WAVES=20;
const profiles={
 login:['POST','/auth/login',200,'public'],
 catalog:['GET','/courses?page=1&limit=20',200,'public'],
 course_create:['POST','/courses',201,'instructor'],
 course_detail:['GET','/courses/{courseId}',200,'student'],
 lesson_read_student:['GET','/lessons/{lessonId}',200,'student'],
 course_progress_self:['GET','/courses/{courseId}/progress',200,'student'],
 course_progress_owner:['GET','/courses/{courseId}/progress?studentId={studentId}',200,'instructor'],
 enroll:['POST','/courses/{courseId}/enroll',201,'student'],
 progress_write:['POST','/lessons/{lessonId}/progress',200,'student'],
 quiz_start:['POST','/quizzes/{quizId}/attempts',201,'student'],
 quiz_submit:['POST','/submissions/{submissionId}/submit',200,'student'],
 result_read:['GET','/submissions/{submissionId}',200,'student'],
 analytics_basic:['GET','/courses/{courseId}/analytics?page=1&limit=20',200,'instructor'],
 risk:['GET','/courses/{courseId}/risk-students?page=1&limit=20&riskLevel=ALL',200,'instructor'],
 my_courses:['GET','/me/courses?page=1&limit=20',200,'student'],
 quiz_read:['GET','/quizzes/{quizId}',200,'student'],
 overview:['GET','/courses/{courseId}/analytics/overview',200,'instructor'],
 videos:['GET','/courses/{courseId}/analytics/videos?page=1&limit=20',200,'instructor'],
 quizzes:['GET','/courses/{courseId}/analytics/quizzes?page=1&limit=20',200,'instructor']
};
const hash=value=>createHash('sha256').update(Buffer.isBuffer(value)||typeof value==='string'?value:JSON.stringify(value)).digest('hex');
function buildPlan(){
 const base=buildDataset({seed:SEED,asOf:AS_OF});
 const tables=structuredClone(base.tables), baseLengths=Object.fromEntries(Object.entries(tables).map(([k,v])=>[k,v.length]));
 const students=base.accounts.filter(a=>a.role==='student').slice(0,CONCURRENCY);
 const teachers=base.accounts.filter(a=>a.role==='instructor');
 const studentIds=new Set(base.accounts.filter(a=>a.role==='student').map(a=>a.id));
 const enrolledByCourse=new Map();
 for(const e of base.tables.enrollments)if(studentIds.has(e.student_id)&&['active','completed'].includes(e.status)&&!enrolledByCourse.has(e.course_id))enrolledByCourse.set(e.course_id,e.student_id);
 const id=k=>uuid(SEED,k), stamp=AS_OF, matrix=[];
 const moduleByCourse=new Map(tables.modules.map(m=>[m.course_id,m.id]));
 const courseById=new Map(tables.courses.map(c=>[c.id,c]));
 const firstResult=new Map();for(const s of base.tables.submissions)if(s.status==='submitted'&&!firstResult.has(s.student_id))firstResult.set(s.student_id,s);
 const lessonModule=new Map(base.tables.lessons.map(l=>[l.id,l.module_id]));
 const firstQuiz=new Map();for(const q of base.tables.quizzes)if(!firstQuiz.has(lessonModule.get(q.lesson_id)))firstQuiz.set(lessonModule.get(q.lesson_id),q);
 const add=(table,row)=>tables[table].push(row);
 for(let wave=0;wave<WARMUP_WAVES+MEASURED_WAVES;wave++){
  const cache=new Map(), enrollCache=new Map();
  const rows=students.map((student,index)=>{
   const courseId=student.courses[0].id;
   const group=index%teachers.length, teacher=teachers[group];
   if(!enrollCache.has(group)){
    const target=id(`enroll/${wave}/${group}`); enrollCache.set(group,target);
    add('courses',{id:target,instructor_id:teacher.id,title:`[NFR01] enrollment ${wave}/${group}`,status:'published',created_at:stamp});
   }
   const makeQuiz=kind=>{
    const key=kind+'/'+courseId;
    if(cache.has(key))return cache.get(key);
    const lessonId=id(`${kind}/${wave}/${courseId}/lesson`), quizId=id(`${kind}/${wave}/${courseId}/quiz`);
    const questionId=id(`${kind}/${wave}/${courseId}/question`), correct=id(`${kind}/${wave}/${courseId}/yes`);
    add('lessons',{id:lessonId,module_id:moduleByCourse.get(courseId),title:`NFR01 ${kind} ${wave}`,type:'quiz',order_index:100+wave*2+(kind==='submit'?1:0),required:false});
    add('quizzes',{id:quizId,lesson_id:lessonId,title:`NFR01 ${kind}`,max_attempts:3,status:'published'});
    add('questions',{id:questionId,quiz_id:quizId,text:'2 + 2 = ?',points:1,order_index:0,type:'single'});
    add('options',{id:correct,question_id:questionId,text:'4',is_correct:true});
    add('options',{id:id(`${kind}/${wave}/${courseId}/no`),question_id:questionId,text:'5',is_correct:false});
    const q={quizId,questionId,correct,owner:courseById.get(courseId).instructor_id};cache.set(key,q);return q;
   };
   const start=makeQuiz('start'), submit=makeQuiz('submit');
   const submissionId=id(`submit/${wave}/${student.id}`);
   add('submissions',{id:submissionId,quiz_id:submit.quizId,student_id:student.id,attempt_no:1,status:'in_progress',score:null,submitted_at:null});
   const result=firstResult.get(student.id);
   if(!result)throw new Error('NFR01_RESULT_FIXTURE_MISSING');
   const readQuiz=firstQuiz.get(moduleByCourse.get(courseId));
   const ownerStudentId=enrolledByCourse.get(teacher.courses[0].id);
   if(!ownerStudentId)throw new Error('NFR01_OWNER_STUDENT_FIXTURE_MISSING');
   return {studentId:student.id,instructorId:teacher.id,courseId,teacherCourseId:teacher.courses[0].id,ownerStudentId,
    enrollCourseId:enrollCache.get(group),lessonId:student.courses[0].lessonId,startQuizId:start.quizId,
    submissionId,resultId:result.id,readQuizId:readQuiz.id,answer:{questionId:submit.questionId,selectedOptionIds:[submit.correct]}};
  });
  matrix.push(rows);
 }
 return {kind:'NFR01_DATASET_V1',seed:SEED,asOf:AS_OF,baseFingerprint:base.fingerprint,
  fingerprint:hash(tables),tables,baseLengths,accounts:base.accounts,matrix,
  counts:Object.fromEntries(Object.entries(tables).map(([k,v])=>[k,v.length]))};
}
function requestFor(profile,row,wave,index,accounts){
 const [method,path,status,role]=profiles[profile]||[];
 if(!method)throw new Error('NFR01_PROFILE_INVALID');
 const actor=accounts.find(a=>a.id===(role==='instructor'?row.instructorId:row.studentId));
 let route=path.replace('{courseId}',profile==='enroll'?row.enrollCourseId:role==='instructor'?row.teacherCourseId:row.courseId)
  .replace('{lessonId}',row.lessonId).replace('{quizId}',profile==='quiz_start'?row.startQuizId:row.readQuizId)
  .replace('{submissionId}',profile==='quiz_submit'?row.submissionId:row.resultId).replace('{studentId}',row.ownerStudentId);
 let body;
 if(profile==='login')body={email:actor.email,password:actor.password};
 if(profile==='course_create')body={title:`[NFR01] create ${wave}/${index}`,description:'Synthetic test only',status:'draft'};
 if(profile==='progress_write')body={watchedSeconds:3};
 if(profile==='quiz_submit')body={answers:[row.answer]};
 const expected=profile==='lesson_read_student'?{courseId:row.courseId,lessonId:row.lessonId}:
  profile==='course_progress_self'?{courseId:row.courseId,studentId:row.studentId}:
  profile==='course_progress_owner'?{courseId:row.teacherCourseId,studentId:row.ownerStudentId}:null;
 return {method,path:'/api/v1'+route,status,actorId:role==='public'?null:actor.id,...(expected?{expected}:{}),...(body?{body}:{})};
}
function validResponse(profile,b,request){
 if(!b||typeof b!=='object')return false;
 if(profile==='lesson_read_student'){
  const l=b.lesson,e=request?.expected;
  return !!e&&b.courseId===e.courseId&&l?.id===e.lessonId&&l.type==='video'&&l.videoStatus==='ready'&&
   l.videoAsset?.lessonId===e.lessonId&&l.videoAsset?.status==='ready'&&Number.isInteger(l.videoAsset?.duration)&&l.videoAsset.duration>0&&
   typeof l.videoAsset.storageUrl==='string'&&!Object.hasOwn(l,'contentUrl')&&!Object.hasOwn(l,'questions')&&
   (l.progress===null||!!l.progress&&Number.isFinite(l.progress.percent)&&l.progress.percent>=0&&l.progress.percent<=100&&
    typeof l.progress.completed==='boolean'&&Number.isInteger(l.progress.lastPosition)&&l.progress.lastPosition>=0);
 }
 if(['course_progress_self','course_progress_owner'].includes(profile)){
  const e=request?.expected,p=b.courseProgress;
  return !!e&&b.courseId===e.courseId&&b.studentId===e.studentId&&['active','completed'].includes(b.enrollmentStatus)&&!!p&&
   Number.isInteger(p.requiredLessons)&&p.requiredLessons>=0&&Number.isInteger(p.completedLessons)&&p.completedLessons>=0&&p.completedLessons<=p.requiredLessons&&
   p.percent===(p.requiredLessons?Math.round(p.completedLessons*10000/p.requiredLessons)/100:0)&&
   p.completed===(p.requiredLessons>0&&p.requiredLessons===p.completedLessons);
 }
 if(profile==='login')return typeof b.accessToken==='string'&&typeof b.refreshToken==='string'&&!!b.user?.id;
 if(['catalog','my_courses'].includes(profile))return Array.isArray(b.items)&&Number.isInteger(b.total);
 if(profile==='course_detail')return Array.isArray(b.modules)&&b.isEnrolled===true;
 if(profile==='course_create')return typeof b.id==='string'&&b.status==='draft';
 if(profile==='enroll')return typeof b.id==='string'&&b.status==='active';
 if(profile==='progress_write')return b.lastPosition===3&&typeof b.completed==='boolean';
 if(profile==='quiz_start')return b.status==='in_progress'&&b.attemptNo===1;
 if(profile==='quiz_submit')return b.status==='submitted'&&b.score===100&&b.passed===true;
 if(profile==='result_read')return b.status==='submitted'&&Number.isFinite(b.score);
 if(profile==='quiz_read')return Array.isArray(b.questions)&&b.status==='published';
 if(profile==='analytics_basic')return Array.isArray(b.items)&&Number.isFinite(b.totalStudents);
 if(profile==='overview')return Array.isArray(b.modules)&&b.scoreHistogram?.bins?.length===5;
 return Array.isArray(b.items)&&Number.isInteger(b.total)&&!!b.generatedAt&&(profile!=='risk'||!!b.summary);
}
module.exports={profiles,buildPlan,requestFor,validResponse,hash,SEED,AS_OF,CONCURRENCY,WARMUP_WAVES,MEASURED_WAVES};
