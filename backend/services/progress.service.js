const { assertUuid, serviceError } = require('./course.service');

function invalidProgress(message) {
  return serviceError('INVALID_PROGRESS', message);
}

function validateProgressInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      !Number.isInteger(body.watchedSeconds) || body.watchedSeconds < 0 ||
      body.watchedSeconds > 2147483647) {
    throw invalidProgress('watchedSeconds phải là số nguyên không âm trong giới hạn INTEGER.');
  }
  // Other client fields never influence identity, duration, completion or logs.
  return body.watchedSeconds;
}

function calculateProgress(watchedSeconds, duration) {
  if (!Number.isInteger(duration) || duration < 1 || duration > 2147483647 ||
      !Number.isInteger(watchedSeconds) || watchedSeconds < 0 || watchedSeconds > duration) {
    throw invalidProgress('Vị trí xem phải nằm trong thời lượng video hợp lệ.');
  }
  return {
    percent: Math.round(watchedSeconds * 10000 / duration) / 100,
    // Compare the raw ratio exactly before percent rounding (32-bit seconds).
    completed: watchedSeconds * 10 >= duration * 9,
    lastPosition: watchedSeconds
  };
}

async function updateLessonProgress(db, lessonId, body, user) {
  if (user?.role !== 'student') throw serviceError('FORBIDDEN', 'Chỉ student được cập nhật tiến độ.', 403);
  assertUuid(lessonId, 'lessonId');
  const watchedSeconds = validateProgressInput(body);
  const client = await db.connect();
  let began = false;
  let releaseError;
  try {
    await client.query('BEGIN');
    began = true;
    await client.query('SELECT c.id FROM courses c JOIN modules m ON m.course_id=c.id JOIN lessons l ON l.module_id=m.id WHERE l.id=$1 FOR SHARE OF c', [lessonId]);
    const lesson = (await client.query(
      `SELECT l.type, c.id AS course_id, c.status AS course_status
       FROM lessons l JOIN modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id
       WHERE l.id = $1 FOR SHARE OF c, m, l`, [lessonId]
    )).rows[0];
    if (!lesson || lesson.course_status !== 'published') {
      throw serviceError('NOT_FOUND', 'Không tìm thấy lesson.', 404);
    }
    // Serialize writes per student/course, including the first insert. This also
    // prevents enrollment revocation mid-write and duplicate completion events.
    const enrollment = (await client.query(
      `SELECT status FROM enrollments WHERE student_id = $1 AND course_id = $2 FOR UPDATE`,
      [user.id, lesson.course_id]
    )).rows[0];
    if (!enrollment || !['active', 'completed'].includes(enrollment.status)) {
      throw serviceError('FORBIDDEN', 'Student chưa enroll hợp lệ vào khóa học này.', 403);
    }
    if (lesson.type !== 'video') throw invalidProgress('Chỉ hỗ trợ tiến độ của lesson video.');
    const asset = (await client.query(
      'SELECT id, duration, status FROM video_assets WHERE lesson_id = $1 FOR SHARE', [lessonId]
    )).rows[0];
    if (!asset || asset.status !== 'ready') throw invalidProgress('Video chưa sẵn sàng để ghi nhận tiến độ.');
    const current = calculateProgress(watchedSeconds, asset.duration);
    const previous = (await client.query(
      'SELECT completed FROM lesson_progress WHERE student_id = $1 AND lesson_id = $2 FOR UPDATE',
      [user.id, lessonId]
    )).rows[0];
    const saved = (await client.query(
      `INSERT INTO lesson_progress (student_id, lesson_id, percent, completed, last_position, updated_at)
       VALUES ($1, $2, $3, $4, $5, clock_timestamp())
       ON CONFLICT (student_id, lesson_id) DO UPDATE
       SET percent = GREATEST(lesson_progress.percent, EXCLUDED.percent),
           completed = lesson_progress.completed OR EXCLUDED.completed,
           last_position = EXCLUDED.last_position, updated_at = clock_timestamp()
       RETURNING percent, completed, last_position`,
      [user.id, lessonId, current.percent, current.completed, current.lastPosition]
    )).rows[0];
    await require('./course-summary.service').syncEnrollment(client, lesson.course_id, user.id);
    await client.query('COMMIT');
    return {
      progress: { percent: Number(saved.percent), completed: saved.completed, lastPosition: saved.last_position },
      completedNow: saved.completed && !previous?.completed,
      context: { studentId: user.id, courseId: lesson.course_id, lessonId,
        videoAssetId: asset.id, currentTime: watchedSeconds, duration: asset.duration,
        positionPercent: current.percent }
    };
  } catch (error) {
    if (began) {
      try { await client.query('ROLLBACK'); } catch (rollbackError) { releaseError = rollbackError; }
    }
    throw error;
  } finally {
    client.release(releaseError);
  }
}

module.exports = { validateProgressInput, calculateProgress, updateLessonProgress };
