'use strict';
// Internal local operator step; no public auto-ready route is introduced.
const { Pool } = require('../../backend/node_modules/pg');
const { reviewVideoAsset } = require('../../backend/services/video-asset.service.js');
const { secret, databaseUrl } = require('./database.cjs');
async function main() {
  const [lessonId, ...extra] = process.argv.slice(2);
  if (extra.length || !/^[a-f0-9-]{36}$/i.test(lessonId || '')) throw new Error('LOCAL_LESSON_INVALID');
  const pool = new Pool({ connectionString: databaseUrl('edutrack_local_runtime', secret('runtime_password')), max: 1 });
  try {
    const row = (await pool.query('SELECT storage_url,duration,status,xmin::text AS version FROM video_assets WHERE lesson_id=$1', [lessonId])).rows[0];
    if (!row || row.duration !== 120 || !/^http:\/\/127\.0\.0\.1:\d+\/fixtures\/lesson-120s\.mp4$/.test(row.storage_url))
      throw new Error('LOCAL_TECHNICAL_VIDEO_REQUIRED');
    if (row.status === 'processing') await reviewVideoAsset(pool, lessonId, row.version, 'ready');
    else if (row.status !== 'ready') throw new Error('LOCAL_VIDEO_NOT_REVIEWABLE');
    console.log(JSON.stringify({ status: 'READY', lessonId, source: 'LOCAL_120S_TECHNICAL_FIXTURE' }));
  } finally { await pool.end(); }
}
main().catch(() => { console.error('LOCAL_VIDEO_REVIEW_FAILED (private values omitted)'); process.exitCode = 1; });
