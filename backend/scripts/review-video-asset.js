#!/usr/bin/env node
// Trusted local/demo operator command; not an API for an instructor's browser.
// Run from backend/ so config/db loads backend/.env, or export DATABASE_URL.
const { pool } = require('../config/db');
const { assertUuid } = require('../services/course.service');
const { reviewVideoAsset } = require('../services/video-asset.service');

async function main(args) {
  const [lessonId, version, status, confirmation] = args;
  assertUuid(lessonId, 'lessonId');
  if (args.length === 1) {
    const result = await pool.query(
      `SELECT v.id, v.lesson_id, v.duration, v.status, v.xmin::text AS review_version
       FROM video_assets v JOIN lessons l ON l.id = v.lesson_id
       WHERE v.lesson_id = $1 AND l.type = 'video'`, [lessonId]
    );
    if (!result.rows[0]) throw new Error('VIDEO_ASSET_NOT_FOUND');
    // Do not print signed storage URLs, credentials, or raw database errors.
    console.log(JSON.stringify(result.rows[0], null, 2));
    return;
  }
  if (args.length !== 4 || confirmation !== '--confirm-media-reviewed') {
    throw new Error('INVALID_ARGUMENTS');
  }
  const result = await reviewVideoAsset(pool, lessonId, version, status);
  console.log(JSON.stringify(result, null, 2));
}

if (require.main === module) {
  main(process.argv.slice(2))
    .catch((error) => {
      console.error(error.code === 'VIDEO_REVIEW_CONFLICT'
        ? 'Asset đã thay đổi. Đọc lại review_version và kiểm tra lại nguồn video.'
        : 'Không hoàn tất kiểm tra. Dùng: node scripts/review-video-asset.js <lessonId> [<review_version> <ready|failed> --confirm-media-reviewed]');
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}

module.exports = { main };
