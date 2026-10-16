const course = require('./course.service');
const { validateVideoAsset, mapVideoAsset, upsertVideoAsset } = require('./video-asset.service');

const LESSON_COLUMNS = 'id, module_id, title, type, order_index, required, content, content_url';

function validateLessonInput(body, partial, currentType) {
  // Reuse the existing lesson validation, but handle nested video-only PATCH too.
  const hasAsset = body && Object.hasOwn(body, 'videoAsset');
  const base = hasAsset && partial && Object.keys(body).length === 1
    ? {}
    : course.validateContentInput(body, partial, true);
  if (body && (Object.hasOwn(body, 'status') || Object.hasOwn(body, 'videoStatus'))) {
    throw course.serviceError('INVALID_REQUEST', 'Trạng thái video do backend quản lý.');
  }
  const effectiveType = base.type ?? currentType;
  if (effectiveType === 'video' && Object.hasOwn(body, 'contentUrl')) {
    throw course.serviceError('INVALID_REQUEST', 'Lesson video sử dụng videoAsset.storageUrl, không dùng contentUrl.');
  }
  if (hasAsset && effectiveType !== 'video') {
    throw course.serviceError('INVALID_REQUEST', 'videoAsset chỉ dùng cho lesson video.');
  }
  return { input: base, asset: hasAsset ? validateVideoAsset(body.videoAsset) : undefined };
}

function assertOwner(row, user, resource) {
  if (!row) throw course.serviceError('NOT_FOUND', `Không tìm thấy ${resource}.`, 404);
  if (!['instructor', 'admin'].includes(user.role) ||
      (user.role !== 'admin' && user.id !== row.instructor_id)) {
    throw course.serviceError('FORBIDDEN', 'Bạn không có quyền với tài nguyên này.', 403);
  }
}

async function inTransaction(db, action) {
  const client = await db.connect();
  let began = false;
  let releaseError;
  try {
    await client.query('BEGIN');
    began = true;
    const result = await action(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    if (began) {
      try { await client.query('ROLLBACK'); } catch (rollbackError) { releaseError = rollbackError; }
    }
    throw error;
  } finally {
    client.release(releaseError);
  }
}

function mutationResponse(row, asset) {
  const lesson = course.mapLesson(row, true);
  // D1: never expose the legacy URL in video mutation responses.
  if (row.type === 'video') delete lesson.contentUrl;
  return {
    ...lesson,
    videoAsset: row.type === 'video' ? mapVideoAsset(asset) : null,
    videoStatus: row.type === 'video' ? asset?.status ?? null : null,
    progress: null
  };
}

async function createLesson(db, moduleId, body, user) {
  course.assertUuid(moduleId, 'moduleId');
  const { input, asset } = validateLessonInput(body, false);
  return inTransaction(db, async (client) => {
    await client.query('SELECT c.id FROM courses c JOIN modules m ON m.course_id=c.id WHERE m.id=$1 FOR UPDATE OF c', [moduleId]);
    const owner = await client.query(
      `SELECT m.id, c.instructor_id FROM modules m JOIN courses c ON c.id = m.course_id
       WHERE m.id = $1 FOR UPDATE OF c, m`, [moduleId]
    );
    assertOwner(owner.rows[0], user, 'module');
    const inserted = await client.query(
      `INSERT INTO lessons (module_id, title, type, order_index, required, content, content_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING ${LESSON_COLUMNS}`,
      [moduleId, input.title, input.type, input.orderIndex, input.required ?? true,
        input.content ?? null, input.type === 'video' ? null : input.contentUrl ?? null]
    );
    const row = inserted.rows[0];
    const video = asset ? await upsertVideoAsset(client, row.id, asset) : null;
    return mutationResponse(row, video);
  });
}

async function updateLesson(db, lessonId, body, user) {
  course.assertUuid(lessonId, 'lessonId');
  return inTransaction(db, async (client) => {
    await client.query('SELECT c.id FROM courses c JOIN modules m ON m.course_id=c.id JOIN lessons l ON l.module_id=m.id WHERE l.id=$1 FOR UPDATE OF c', [lessonId]);
    const existing = await client.query(
      `SELECT l.*, c.instructor_id FROM lessons l JOIN modules m ON m.id = l.module_id
       JOIN courses c ON c.id = m.course_id WHERE l.id = $1 FOR UPDATE OF c, l`, [lessonId]
    );
    const row = existing.rows[0];
    assertOwner(row, user, 'lesson');
    const attempted = await client.query('SELECT 1 FROM submissions s JOIN quizzes q ON q.id=s.quiz_id WHERE q.lesson_id=$1 LIMIT 1', [lessonId]);
    if (attempted.rows.length) throw course.serviceError('QUIZ_LOCKED', 'Lesson đã có bài làm, không được thay đổi.', 409);
    const { input, asset } = validateLessonInput(body, true, row.type);
    const effectiveType = input.type ?? row.type;
    // Locking the lesson serializes mutations; retain assets on quiz switches so
    // existing video/watch data is not silently deleted by a metadata PATCH.
    if (effectiveType === 'video') input.contentUrl = null;
    const fields = Object.keys(input);
    let saved = row;
    if (fields.length) {
      const columns = { orderIndex: 'order_index', contentUrl: 'content_url' };
      const result = await client.query(
        `UPDATE lessons SET ${fields.map((key, i) => `${columns[key] || key} = $${i + 1}`).join(', ')}
         WHERE id = $${fields.length + 1} RETURNING ${LESSON_COLUMNS}`,
        [...fields.map((key) => input[key]), lessonId]
      );
      saved = result.rows[0];
    }
    const video = asset ? await upsertVideoAsset(client, lessonId, asset)
      : (await client.query(
        'SELECT id, lesson_id, storage_url, duration, status FROM video_assets WHERE lesson_id = $1',
        [lessonId]
      )).rows[0];
    return mutationResponse(saved, video);
  });
}

module.exports = { createLesson, updateLesson, validateLessonInput };
