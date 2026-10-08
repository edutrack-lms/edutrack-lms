// Implementation draft for QA review (BE-VIDEO-01).
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateVideoAsset, mapVideoAsset, reviewVideoAsset } = require('../services/video-asset.service');
const { validateLessonInput, createLesson, updateLesson } = require('../services/lesson.service');

const id = '00000000-0000-4000-8000-000000000090';
const user = { id, role: 'instructor' };
const asset = { storageUrl: 'https://media.example.test/video.mp4', duration: 600 };
const input = { title: 'Video', type: 'video', orderIndex: 0, videoAsset: asset };

test('video asset validation accepts only complete bounded HTTP(S) metadata', () => {
  assert.deepEqual(validateVideoAsset(asset), asset);
  assert.equal(validateVideoAsset({ ...asset, duration: 2147483647 }).duration, 2147483647);
  const invalid = [null, [], {}, { storageUrl: asset.storageUrl }, { duration: 1 },
    { ...asset, status: 'ready' }, { ...asset, other: true },
    ...[0, -1, 1.1, '600', 2147483648, Infinity].map((duration) => ({ ...asset, duration })),
    ...['', '/local.mp4', 'file:///tmp/movie', 'javascript:alert(1)',
      'https://user:secret@example.test/video.mp4', ' https://example.test/video.mp4',
      `https://example.test/${'a'.repeat(500)}`].map((storageUrl) => ({ ...asset, storageUrl }))];
  for (const value of invalid) {
    assert.throws(() => validateVideoAsset(value), { code: 'INVALID_REQUEST', status: 400 });
  }
});

test('nested-only PATCH uses stored type and rejects legacy video/status input', () => {
  assert.deepEqual(validateLessonInput({ videoAsset: asset }, true, 'video'), { input: {}, asset });
  assert.deepEqual(validateLessonInput({ title: 'New' }, true, 'video').input, { title: 'New' });
  for (const body of [{}, null, [], { videoAsset: null }, { contentUrl: 'https://old.test/v.mp4' },
    { title: 'New', status: 'ready' }, { title: 'New', videoStatus: 'ready' }]) {
    assert.throws(() => validateLessonInput(body, true, 'video'), { code: 'INVALID_REQUEST' });
  }
  assert.throws(() => validateLessonInput({ videoAsset: asset }, true, 'quiz'), { code: 'INVALID_REQUEST' });
  assert.throws(() => validateLessonInput({ ...input, type: 'quiz' }, false), { code: 'INVALID_REQUEST' });
  assert.equal(validateLessonInput({ videoAsset: asset, type: 'video' }, true, 'quiz').asset.duration, 600);
});

test('processing and failed assets never expose URLs in mutation responses', () => {
  const row = { id, lesson_id: id, storage_url: asset.storageUrl, duration: 600 };
  for (const status of ['processing', 'failed']) assert.equal(mapVideoAsset({ ...row, status }), null);
  assert.equal(mapVideoAsset(null), null);
  assert.deepEqual(mapVideoAsset({ ...row, status: 'ready' }), {
    id, lessonId: id, storageUrl: asset.storageUrl, duration: 600, status: 'ready'
  });
});

function transactionDb({ failAt, rollbackFails = false, owner = user.id } = {}) {
  const calls = [];
  const failure = new Error('simulated database failure');
  let releaseCount = 0;
  let releaseError;
  const client = {
    async query(sql) {
      calls.push(sql);
      if (failAt && sql.includes(failAt)) throw failure;
      if (sql === 'ROLLBACK' && rollbackFails) throw new Error('rollback failure');
      if (sql.includes('FROM modules m')) return { rows: [{ id, instructor_id: owner }] };
      if (sql.includes('INSERT INTO lessons')) return { rows: [{ id, module_id: id, title: 'Video', type: 'video', order_index: 0, required: true }] };
      if (sql.includes('INSERT INTO video_assets')) return { rows: [{ id, lesson_id: id, ...asset, status: 'processing' }] };
      return { rows: [] };
    },
    release(error) { releaseCount++; releaseError = error; }
  };
  const db = {
    async connect() { return client; },
    async query() { assert.fail('Transaction must never use pool.query'); }
  };
  return { db, calls, failure, released: () => ({ releaseCount, releaseError }) };
}

test('lesson and asset writes share one client and COMMIT only after both succeed', async () => {
  const mock = transactionDb();
  const result = await createLesson(mock.db, id, input, user);
  assert.equal(result.videoStatus, 'processing');
  assert.equal(result.videoAsset, null);
  assert.equal(result.contentUrl, undefined);
  assert.equal(mock.calls[0], 'BEGIN');
  assert.equal(mock.calls.at(-1), 'COMMIT');
  assert.equal(mock.released().releaseCount, 1);
});

for (const failAt of ['BEGIN', 'INSERT INTO lessons', 'INSERT INTO video_assets', 'COMMIT']) {
  test(`failure at ${failAt} releases the connection and rolls back if begun`, async () => {
    const mock = transactionDb({ failAt });
    await assert.rejects(createLesson(mock.db, id, input, user), (error) => error === mock.failure);
    assert.equal(mock.calls.includes('ROLLBACK'), failAt !== 'BEGIN');
    assert.equal(mock.released().releaseCount, 1);
  });
}

test('failed rollback discards the client while preserving the original error', async () => {
  const mock = transactionDb({ failAt: 'INSERT INTO video_assets', rollbackFails: true });
  await assert.rejects(createLesson(mock.db, id, input, user), (error) => error === mock.failure);
  assert.ok(mock.released().releaseError);
});

test('ownership is rechecked under the transaction lock before inserting', async () => {
  const mock = transactionDb({ owner: 'different-owner' });
  await assert.rejects(createLesson(mock.db, id, input, user), { code: 'FORBIDDEN' });
  assert.equal(mock.calls.some((sql) => sql.includes('INSERT')), false);
  assert.equal(mock.calls.at(-1), 'ROLLBACK');
});

test('missing lesson rolls back and returns 404', async () => {
  const mock = transactionDb();
  await assert.rejects(updateLesson(mock.db, id, { title: 'New' }, user), { code: 'NOT_FOUND', status: 404 });
  assert.equal(mock.calls.at(-1), 'ROLLBACK');
});

test('internal status review rejects invalid inputs and stale results', async () => {
  const db = { async query() { return { rows: [] }; } };
  for (const [version, status] of [['', 'ready'], ['abc', 'ready'], ['123', 'processing']]) {
    await assert.rejects(reviewVideoAsset(db, id, version, status), { code: 'INVALID_REQUEST' });
  }
  await assert.rejects(reviewVideoAsset(db, id, '123', 'ready'), { code: 'VIDEO_REVIEW_CONFLICT', status: 409 });
});
