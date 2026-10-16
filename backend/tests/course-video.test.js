// BE-VIDEO-02 implementation draft for Tài's QA review.
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { findCourseWithContent } = require('../services/course.service');

const courseId = randomUUID();
const moduleId = randomUUID();
const lessonId = randomUUID();
const course = { id: courseId, instructor_id: randomUUID(), title: 'Course', status: 'published' };
const moduleRow = { id: moduleId, course_id: courseId, title: 'Module', order_index: 0 };
const lesson = { id: lessonId, module_id: moduleId, title: 'Video', type: 'video',
  order_index: 0, required: true, content: 'Private text', content_url: 'https://legacy.test/video.mp4' };
const asset = { id: randomUUID(), lesson_id: lessonId, storage_url: 'https://media.test/ready.mp4',
  duration: 600, status: 'ready' };

function fixture({ courseRow = course, modules = [moduleRow], lessons = [lesson], assets = [asset] } = {}) {
  const calls = [];
  const db = { async query(sql, values) {
    calls.push({ sql, values });
    if (sql.includes('FROM courses WHERE')) return { rows: courseRow ? [courseRow] : [] };
    if (sql.includes('FROM modules WHERE')) return { rows: modules };
    if (sql.includes('FROM lessons WHERE')) return { rows: lessons.filter((row) => row.module_id === values[0]) };
    if (sql.includes('FROM quizzes')) return { rows: [] };
    if (sql.includes('FROM video_assets WHERE')) return { rows: assets };
    assert.fail(`Unexpected query: ${sql}`);
  } };
  return { db, calls, videoCalls: () => calls.filter(({ sql }) => sql.includes('FROM video_assets')) };
}

test('authorized course detail maps ready metadata without legacy URL or raw DB fields', async () => {
  const { db } = fixture();
  const result = await findCourseWithContent(db, courseId, true);
  const item = result.modules[0].lessons[0];
  assert.deepEqual(item.videoAsset, {
    id: asset.id, lessonId, storageUrl: asset.storage_url, duration: 600, status: 'ready'
  });
  assert.equal(item.videoStatus, 'ready');
  assert.equal(item.content, 'Private text');
  assert.equal(item.contentUrl, undefined);
  assert.equal(item.progress, null, 'no enrolled student context was supplied');
  assert.equal(JSON.stringify(result).includes('legacy.test'), false);
  assert.equal(JSON.stringify(result).includes('storage_url'), false);
});

for (const status of ['processing', 'failed']) {
  test(`${status} video exposes its status but not metadata or any playable URL`, async () => {
    const { db } = fixture({ assets: [{ ...asset, status }] });
    const result = await findCourseWithContent(db, courseId, true);
    const item = result.modules[0].lessons[0];
    assert.equal(item.videoAsset, null);
    assert.equal(item.videoStatus, status);
    assert.equal(item.contentUrl, undefined);
    assert.equal(JSON.stringify(result).includes(asset.storage_url), false);
  });
}

test('a video without an asset does not fall back to legacy contentUrl', async () => {
  const { db } = fixture({ assets: [] });
  const item = (await findCourseWithContent(db, courseId, true)).modules[0].lessons[0];
  assert.equal(item.videoAsset, null);
  assert.equal(item.videoStatus, null);
  assert.equal(item.contentUrl, undefined);
});

test('public outline neither fetches nor exposes video metadata/status/private content', async () => {
  const { db, videoCalls } = fixture();
  const item = (await findCourseWithContent(db, courseId, false)).modules[0].lessons[0];
  assert.equal(item.title, 'Video');
  assert.equal(item.videoAsset, null);
  assert.equal(item.videoStatus, null);
  assert.equal(item.progress, null);
  assert.equal(item.content, undefined);
  assert.equal(item.contentUrl, undefined);
  assert.equal(videoCalls().length, 0);
});

test('quiz keeps existing authorized content and never loads its retained video asset', async () => {
  const { db, videoCalls } = fixture({ lessons: [{ ...lesson, type: 'quiz' }] });
  const item = (await findCourseWithContent(db, courseId, true)).modules[0].lessons[0];
  assert.equal(item.content, lesson.content);
  assert.equal(item.contentUrl, lesson.content_url);
  assert.equal(item.videoAsset, null);
  assert.equal(item.videoStatus, null);
  assert.equal(videoCalls().length, 0);
});

test('batch metadata query is course-scoped and preserves module/lesson ordering', async () => {
  const secondModule = { ...moduleRow, id: randomUUID(), order_index: 1 };
  const secondLesson = { ...lesson, id: randomUUID(), module_id: secondModule.id };
  const quiz = { ...lesson, id: randomUUID(), type: 'quiz', order_index: 1 };
  const { db, videoCalls } = fixture({
    modules: [moduleRow, secondModule], lessons: [lesson, quiz, secondLesson],
    assets: [{ ...asset, id: randomUUID(), lesson_id: secondLesson.id, status: 'failed' }, asset]
  });
  const result = await findCourseWithContent(db, courseId, true);
  assert.deepEqual(result.modules.map((item) => item.id), [moduleId, secondModule.id]);
  assert.deepEqual(result.modules[0].lessons.map((item) => item.id), [lessonId, quiz.id]);
  assert.equal(result.modules[0].lessons[0].videoAsset.id, asset.id);
  assert.equal(result.modules[0].lessons[1].videoAsset, null);
  assert.equal(result.modules[1].lessons[0].videoStatus, 'failed');
  assert.equal(videoCalls().length, 1);
  assert.deepEqual(videoCalls()[0].values, [[lessonId, secondLesson.id]]);
  assert.match(videoCalls()[0].sql, /ANY\(\$1::uuid\[\]\)/);
});

test('missing course and empty content do not query video assets', async () => {
  for (const options of [{ courseRow: null }, { modules: [] }, { lessons: [] }]) {
    const { db, videoCalls } = fixture(options);
    const result = await findCourseWithContent(db, courseId, true);
    if (options.courseRow === null) assert.equal(result, null);
    else assert.ok(result);
    assert.equal(videoCalls().length, 0);
  }
});

test('metadata query failure propagates instead of silently returning a public fallback', async () => {
  const { db } = fixture();
  const query = db.query;
  const failure = new Error('test database failure');
  db.query = (sql, values) => {
    if (sql.includes('FROM quizzes')) return { rows: [] };
    if (sql.includes('FROM video_assets')) throw failure;
    return query(sql, values);
  };
  await assert.rejects(findCourseWithContent(db, courseId, true), (error) => error === failure);
});
