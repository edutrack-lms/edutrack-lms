'use strict';
const { createHash } = require('node:crypto');
const PREFIX = 'edutrack/sprint5-demo/v1/';
function id(key) {
  const h = createHash('sha256').update(PREFIX + key).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
const accounts = [
  ['instructor', 'instructor'], ['admin', 'admin'], ['new', 'student'],
  ['active', 'student'], ['failed', 'student'], ['passed', 'student'],
  ['sticky', 'student'], ['outsider', 'student']
];
const email = key => `s5.demo.${key}@example.test`;
function buildFixture(videoUrl, duration) {
  const rows = [];
  function add(table, key, values, identity = Object.keys(values)) {
    const row = { id: id(key), ...values };
    rows.push({ table, row, identity: ['id', ...identity] });
    return row.id;
  }
  for (const [key, role] of accounts)
    add('users', `user/${key}`, { name: `S5 Demo ${key}`, email: email(key), role, status: 'active' }, ['email', 'role']);
  const course = add('courses', 'course', { instructor_id: id('user/instructor'), title: '[S5 DEMO v1] Quiz, progress & dashboard', description: 'Dedicated reproducible Sprint 5 demo. Do not use as production content.', category: 'demo', status: 'published' });
  const module = add('modules', 'module', { course_id: course, title: 'Sprint 5 demo', order_index: 0 });
  for (const [key, type, required, order] of [['video', 'video', true, 0], ['quiz', 'quiz', true, 1], ['optional', 'video', false, 2]]) {
    add('lessons', `lesson/${key}`, { module_id: module, title: `S5 demo ${key}`, type, required, order_index: order });
    if (type === 'video') add('video_assets', `asset/${key}`, { lesson_id: id(`lesson/${key}`), storage_url: videoUrl, duration, status: 'ready' });
  }
  const quiz = add('quizzes', 'quiz', { lesson_id: id('lesson/quiz'), title: 'S5 demo: single + multiple', max_attempts: 3, status: 'published' });
  add('questions', 'question/single', { quiz_id: quiz, text: '2 + 2 = ?', type: 'single', points: 1, order_index: 0 });
  add('questions', 'question/multiple', { quiz_id: quiz, text: 'Chon tat ca so chan / Select all even numbers.', type: 'multiple', points: 1, order_index: 1 });
  for (const [key, question, text, correct] of [
    ['single/4', 'single', '4', true], ['single/5', 'single', '5', false],
    ['multiple/2', 'multiple', '2', true], ['multiple/4', 'multiple', '4', true], ['multiple/3', 'multiple', '3', false]
  ]) add('options', `option/${key}`, { question_id: id(`question/${question}`), text, is_correct: correct });
  for (const key of ['new', 'active', 'failed', 'passed', 'sticky']) {
    const done = ['passed', 'sticky'].includes(key);
    add('enrollments', `enrollment/${key}`, { student_id: id(`user/${key}`), course_id: course, status: done ? 'completed' : 'active', enrolled_at: '2026-10-17 09:00:00', completed_at: done ? '2026-10-17 09:10:00' : null }, ['student_id', 'course_id']);
    if (['failed', 'passed', 'sticky'].includes(key)) {
      add('lesson_progress', `progress/${key}/video`, { student_id: id(`user/${key}`), lesson_id: id('lesson/video'), percent: 100, completed: true, last_position: duration, updated_at: '2026-10-17 09:05:00' }, ['student_id', 'lesson_id']);
      add('lesson_progress', `progress/${key}/quiz`, { student_id: id(`user/${key}`), lesson_id: id('lesson/quiz'), percent: done ? 100 : 0, completed: done, last_position: 0, updated_at: '2026-10-17 09:10:00' }, ['student_id', 'lesson_id']);
    }
  }
  // Optional progress is deliberately complete while required progress stays 0.
  add('lesson_progress', 'progress/active/optional', { student_id: id('user/active'), lesson_id: id('lesson/optional'), percent: 100, completed: true, last_position: duration, updated_at: '2026-10-17 09:05:00' }, ['student_id', 'lesson_id']);
  function submission(key, attempt, score) {
    const sub = add('submissions', `submission/${key}/${attempt}`, { quiz_id: quiz, student_id: id(`user/${key}`), attempt_no: attempt, status: score === null ? 'in_progress' : 'submitted', score, submitted_at: score === null ? null : `2026-10-17 09:${attempt === 1 ? '10' : '20'}:00` }, ['quiz_id', 'student_id', 'attempt_no']);
    if (score === null) return;
    for (const q of ['single', 'multiple']) {
      const awarded = score === 100 || (score === 50 && q === 'single') ? 1 : 0;
      const answer = add('answers', `answer/${key}/${attempt}/${q}`, { submission_id: sub, question_id: id(`question/${q}`), selected_option_id: null, awarded_points: awarded });
      const selected = awarded ? (q === 'single' ? ['single/4'] : ['multiple/2', 'multiple/4']) : [];
      for (const option of selected) rows.push({ table: 'answer_options', row: { answer_id: answer, option_id: id(`option/${option}`) }, identity: ['answer_id', 'option_id'] });
    }
  }
  submission('active', 1, null);
  submission('failed', 1, 50);
  submission('passed', 1, 100);
  submission('sticky', 1, 100);
  submission('sticky', 2, 0);
  // Separate authoring playground; mutable editor fields survive reruns.
  const editorCourse = add('courses', 'editor/course', {
    instructor_id: id('user/instructor'), title: '[S5 DEMO v1] Quiz Editor playground',
    description: 'Create/edit/publish playground without seeded attempts.', category: 'demo', status: 'draft'
  }, ['instructor_id']);
  const editorModule = add('modules', 'editor/module', {
    course_id: editorCourse, title: 'Quiz Editor', order_index: 0
  }, ['course_id']);
  for (const [key, order] of [['empty', 0], ['draft', 1]])
    add('lessons', `editor/lesson/${key}`, { module_id: editorModule,
      title: `Quiz Editor ${key}`, type: 'quiz', required: false, order_index: order
    }, ['module_id', 'type']);
  const editorQuiz = add('quizzes', 'editor/quiz', {
    lesson_id: id('editor/lesson/draft'), title: 'Edit me before publishing', max_attempts: 3, status: 'draft'
  }, ['lesson_id']);
  const editor = { courseId: editorCourse, moduleId: editorModule,
    emptyLessonId: id('editor/lesson/empty'), draftLessonId: id('editor/lesson/draft'), draftQuizId: editorQuiz };
  return { editor, rows, courseId: course, quizId: quiz, videoLessonId: id('lesson/video'), accounts: accounts.map(([key, role]) => ({ key, id: id(`user/${key}`), email: email(key), role })) };
}
module.exports = { id, email, accounts, buildFixture };
