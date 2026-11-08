const { createHash } = require('node:crypto');
function uuid(seed, key) {
  const h = createHash('sha256').update(seed + ':' + key).digest('hex').slice(0, 32);
  return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20)}`;
}
function buildDataset({ seed, asOf }) {
  if (!/^[a-z0-9_-]{1,40}$/i.test(seed || '') || !Number.isFinite(Date.parse(asOf))) throw new Error('INVALID_DATASET_INPUT');
  const time = new Date(asOf).getTime();
  const stamp = days => new Date(time - days * 86400000).toISOString();
  const id = key => uuid(seed, key);
  const tables = Object.fromEntries(['users','courses','modules','lessons','video_assets','quizzes','questions','options','enrollments','submissions','answers','answer_options','lesson_progress','watch_sessions'].map(t => [t, []]));
  const accounts = [], students = [], instructors = [], courses = [];
  for (let i = 0; i < 1000; i++) {
    const role = i % 10 === 9 ? 'instructor' : 'student';
    const account = { id: id('user/'+i), role, email: `s7.${seed}.${i}@example.test`, courses: [] };
    accounts.push(account); (role === 'student' ? students : instructors).push(account);
    tables.users.push({ id: account.id, name: `S7 ${role} ${i}`, email: account.email, role, status: 'active', created_at: stamp(20) });
  }
  for (let c = 0; c < 100; c++) {
    const course = { id: id('course/'+c), videos: [], quizzes: [] };
    courses.push(course); instructors[c].courses.push({ id: course.id });
    tables.courses.push({ id: course.id, instructor_id: instructors[c].id, title: `[S7 ${seed}] Course ${c}`, status: 'published', created_at: stamp(20) });
    const moduleId = id(`module/${c}`); tables.modules.push({ id: moduleId, course_id: course.id, title: 'Module', order_index: 0 });
    for (let v = 0; v < 4; v++) {
      const video = { lessonId: id(`video-lesson/${c}/${v}`), id: id(`video/${c}/${v}`), duration: 1200 };
      course.videos.push(video);
      tables.lessons.push({ id: video.lessonId, module_id: moduleId, title: `Video ${v}`, type: 'video', order_index: v, required: v !== 3 });
      tables.video_assets.push({ id: video.id, lesson_id: video.lessonId, storage_url: 'https://media.example.test/synthetic-load.mp4', duration: video.duration, status: 'ready' });
    }
    for (let q = 0; q < 2; q++) {
      const quiz = { id: id(`quiz/${c}/${q}`), lessonId: id(`quiz-lesson/${c}/${q}`), questions: [] };
      course.quizzes.push(quiz);
      tables.lessons.push({ id: quiz.lessonId, module_id: moduleId, title: `Quiz ${q}`, type: 'quiz', order_index: q + 4, required: true });
      tables.quizzes.push({ id: quiz.id, lesson_id: quiz.lessonId, title: `Quiz ${q}`, max_attempts: 3, status: 'published' });
      for (let k = 0; k < 4; k++) {
        const question = { id: id(`question/${c}/${q}/${k}`), correct: id(`option/${c}/${q}/${k}/yes`), wrong: id(`option/${c}/${q}/${k}/no`) };
        quiz.questions.push(question);
        tables.questions.push({ id: question.id, quiz_id: quiz.id, text: `Question ${k}`, points: 25, order_index: k, type: 'single' });
        for (const correct of [true, false]) tables.options.push({ id: correct ? question.correct : question.wrong, question_id: question.id, text: correct ? 'Correct' : 'Incorrect', is_correct: correct });
      }
    }
  }
  students.forEach((student, s) => {
    for (let e = 0; e < 5; e++) {
      const c = (s * 5 + e) % courses.length, course = courses[c];
      student.courses.push({ id: course.id, lessonId: course.videos[0].lessonId, duration: 1200 });
      tables.enrollments.push({ id: id(`enrollment/${s}/${c}`), student_id: student.id, course_id: course.id, status: 'active', enrolled_at: stamp(16) });
      course.videos.forEach((video, v) => {
        const percent = ((s + c + v) % 5) * 25, position = percent * 12;
        tables.lesson_progress.push({ id: id(`progress/${s}/${c}/v${v}`), student_id: student.id, lesson_id: video.lessonId, percent, completed: percent === 100, last_position: position, updated_at: stamp((s + v) % 14) });
        const legacy = (s + c + v) % 11 === 0;
        tables.watch_sessions.push({ id: id(`session/${s}/${c}/${v}`), student_id: student.id, video_id: video.id, started_at: stamp(2), ended_at: stamp(1), max_position: position,
          session_watch_seconds: legacy ? null : ((s + v) % 5) * 10, tracking_started_at: legacy ? null : stamp(2) });
      });
      course.quizzes.forEach((quiz, q) => {
        if ((s + c + q) % 4 === 0) return; // Missing score is distinct from zero.
        const correctCount = (s + c + q) % 5;
        const attempts = (s + q) % 3 === 0 ? [correctCount, 0] : [correctCount];
        attempts.forEach((n, a) => {
          const submission = id(`submission/${s}/${c}/${q}/${a}`);
          tables.submissions.push({ id: submission, quiz_id: quiz.id, student_id: student.id, attempt_no: a + 1, status: 'submitted', score: n * 25, submitted_at: stamp(3 - a) });
          quiz.questions.forEach((question, k) => {
            const answer = id(`answer/${s}/${c}/${q}/${a}/${k}`), selected = k < n ? question.correct : question.wrong;
            tables.answers.push({ id: answer, submission_id: submission, question_id: question.id, selected_option_id: selected, awarded_points: k < n ? 25 : 0 });
            tables.answer_options.push({ answer_id: answer, option_id: selected });
          });
        });
        const passed = correctCount >= 3;
        tables.lesson_progress.push({ id: id(`progress/${s}/${c}/q${q}`), student_id: student.id, lesson_id: quiz.lessonId, percent: passed ? 100 : 0, completed: passed, last_position: 0, updated_at: stamp(2) });
      });
    }
  });
  const fingerprint = createHash('sha256').update(JSON.stringify(tables)).digest('hex');
  return { seed, asOf: new Date(time).toISOString(), fingerprint, tables, accounts,
    counts: Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, rows.length])),
    kind: 'synthetic_load_inputs_not_official_expected_or_playback' };
}
module.exports = { buildDataset, uuid };
