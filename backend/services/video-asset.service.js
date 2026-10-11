const { serviceError, assertUuid } = require('./course.service');

function validateVideoAsset(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some((key) => !['storageUrl', 'duration'].includes(key))) {
    throw serviceError('INVALID_REQUEST', 'videoAsset chỉ nhận storageUrl và duration.');
  }
  if (typeof input.storageUrl !== 'string' || input.storageUrl.length > 500 ||
      input.storageUrl !== input.storageUrl.trim()) {
    throw serviceError('INVALID_REQUEST', 'storageUrl phải là URL HTTP(S) hợp lệ, tối đa 500 ký tự.');
  }
  let url;
  try { url = new URL(input.storageUrl); } catch {
    throw serviceError('INVALID_REQUEST', 'storageUrl phải là URL HTTP(S) hợp lệ.');
  }
  if (!['https:', 'http:'].includes(url.protocol) || !url.hostname || url.username || url.password) {
    throw serviceError('INVALID_REQUEST', 'storageUrl phải là URL HTTP(S), không chứa thông tin đăng nhập.');
  }
  // PostgreSQL INTEGER is signed 32-bit; reject overflow before issuing SQL.
  if (!Number.isInteger(input.duration) || input.duration < 1 || input.duration > 2147483647) {
    throw serviceError('INVALID_REQUEST', 'duration phải là số nguyên từ 1 đến 2147483647 giây.');
  }
  return { storageUrl: input.storageUrl, duration: input.duration };
}

function mapVideoAsset(row) {
  if (!row || row.status !== 'ready') return null;
  return {
    id: row.id, lessonId: row.lesson_id, storageUrl: row.storage_url,
    duration: row.duration, status: row.status
  };
}

async function upsertVideoAsset(client, lessonId, input) {
  const result = await client.query(
    `INSERT INTO video_assets (lesson_id, storage_url, duration, status)
     VALUES ($1, $2, $3, 'processing')
     ON CONFLICT (lesson_id) DO UPDATE
     SET storage_url = EXCLUDED.storage_url, duration = EXCLUDED.duration,
         status = CASE
           WHEN video_assets.storage_url = EXCLUDED.storage_url
             AND video_assets.duration = EXCLUDED.duration
             AND video_assets.status = 'ready' THEN video_assets.status
           ELSE 'processing'::video_status
         END
     RETURNING id, lesson_id, storage_url, duration, status`,
    [lessonId, input.storageUrl, input.duration]
  );
  return result.rows[0];
}

// Internal operator/worker boundary, never mounted as an HTTP endpoint.
// xmin is a short-lived optimistic review token, not a durable business version.
async function reviewVideoAsset(db, lessonId, reviewVersion, status) {
  assertUuid(lessonId, 'lessonId');
  if (!/^\d+$/.test(reviewVersion || '') || !['ready', 'failed'].includes(status)) {
    throw serviceError('INVALID_REQUEST', 'Cần reviewVersion và kết quả ready hoặc failed.');
  }
  const result = await db.query(
    `UPDATE video_assets AS v SET status = $3
     FROM lessons AS l
     WHERE v.lesson_id = $1 AND l.id = v.lesson_id AND l.type = 'video'
       AND v.xmin::text = $2 AND v.status = 'processing'
     RETURNING v.id, v.lesson_id, v.duration, v.status`,
    [lessonId, reviewVersion, status]
  );
  if (!result.rows[0]) {
    throw serviceError('VIDEO_REVIEW_CONFLICT', 'Asset đã thay đổi hoặc không còn processing; hãy kiểm tra lại.', 409);
  }
  return result.rows[0];
}

module.exports = { validateVideoAsset, mapVideoAsset, upsertVideoAsset, reviewVideoAsset };
