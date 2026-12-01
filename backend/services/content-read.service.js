const { assertUuid, serviceError, mapLesson } = require('./course.service');
const { summary } = require('./course-summary.service');

const publicErrors = { INVALID_UUID: 400, INVALID_REQUEST: 400, FORBIDDEN: 403, NOT_FOUND: 404 };

function validateQuery(query, allowed) {
  if (!query || typeof query !== 'object' || Array.isArray(query) ||
      Object.keys(query).some(key => !allowed.includes(key))) {
    throw serviceError('INVALID_REQUEST', 'Tham số truy vấn không hợp lệ.');
  }
}

// Authorization, enrollment and returned data must use one PostgreSQL snapshot.
// A failed rollback makes the pooled connection unusable for the next request.
async function readSnapshot(db, action) {
  let client, began = false, releaseError;
  try {
    client = await db.connect();
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    began = true;
    const result = await action(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    if (began) {
      try { await client.query('ROLLBACK'); } catch (failure) { releaseError = failure; }
    }
    if (error && Object.hasOwn(publicErrors, error.code) && publicErrors[error.code] === error.status) throw error;
    throw serviceError('INTERNAL_ERROR', 'Đã xảy ra lỗi máy chủ.', 500);
  } finally {
    if (client) client.release(releaseError);
  }
}

const privileged = (course, user) => user.role === 'admin' ||
  (user.role === 'instructor' && course.instructor_id === user.id);

async function readLesson(db, lessonId, user, query = {}) {
  assertUuid(lessonId, 'lessonId');
  validateQuery(query, []);
  return readSnapshot(db, async client => {
    // Do not load lesson content, video URLs or student history before access.
    const context = (await client.query(`SELECT l.id, m.course_id, c.instructor_id, c.status
      FROM lessons l JOIN modules m ON m.id=l.module_id
      JOIN courses c ON c.id=m.course_id WHERE l.id=$1`, [lessonId])).rows[0];
    if (!context || (context.status !== 'published' && !privileged(context, user))) {
      throw serviceError('NOT_FOUND', 'Không tìm thấy bài học.', 404);
    }
    if (!privileged(context, user)) {
      if (user.role !== 'student') {
        throw serviceError('FORBIDDEN', 'Bạn không có quyền xem bài học.', 403);
      }
      const enrollment = (await client.query(`SELECT status FROM enrollments
        WHERE course_id=$1 AND student_id=$2 AND status IN ('active','completed')`,
      [context.course_id, user.id])).rows[0];
      if (!enrollment) throw serviceError('FORBIDDEN', 'Bạn chưa ghi danh khóa học này.', 403);
    }

    const row = (await client.query(`SELECT id,module_id,title,type,order_index,required,content,content_url
      FROM lessons WHERE id=$1`, [lessonId])).rows[0];
    const lesson = { ...mapLesson(row, true), videoAsset: null, videoStatus: null, progress: null };
    if (row.type === 'video') {
      delete lesson.contentUrl;
      const asset = (await client.query(`SELECT id,lesson_id,storage_url,duration,status
        FROM video_assets WHERE lesson_id=$1`, [lessonId])).rows[0];
      lesson.videoStatus = asset?.status ?? null;
      if (asset?.status === 'ready') {
        lesson.videoAsset = { id: asset.id, lessonId: asset.lesson_id,
          storageUrl: asset.storage_url, duration: asset.duration, status: asset.status };
      }
    } else if (row.type === 'quiz') {
      const quiz = (await client.query('SELECT id,status FROM quizzes WHERE lesson_id=$1', [lessonId])).rows[0];
      lesson.quizId = quiz?.id ?? null;
      lesson.quizStatus = quiz?.status ?? null;
    }
    if (user.role === 'student') {
      const saved = (await client.query(`SELECT percent,completed,last_position FROM lesson_progress
        WHERE lesson_id=$1 AND student_id=$2`, [lessonId, user.id])).rows[0];
      if (saved) lesson.progress = { percent: Number(saved.percent), completed: saved.completed,
        lastPosition: saved.last_position };
    }
    return { courseId: context.course_id, lesson };
  });
}

async function readCourseProgress(db, courseId, user, query = {}) {
  assertUuid(courseId, 'courseId');
  validateQuery(query, ['studentId']);
  const hasSubject = Object.hasOwn(query, 'studentId');
  if (hasSubject) {
    if (typeof query.studentId !== 'string') {
      throw serviceError('INVALID_REQUEST', 'studentId phải là một UUID duy nhất.');
    }
    assertUuid(query.studentId, 'studentId');
  }
  return readSnapshot(db, async client => {
    const course = (await client.query('SELECT id,instructor_id,status FROM courses WHERE id=$1', [courseId])).rows[0];
    if (!course || (user.role === 'student' && course.status !== 'published')) {
      throw serviceError('NOT_FOUND', 'Không tìm thấy khóa học.', 404);
    }
    // Authorize the course before checking or looking up an instructor's target.
    if (user.role !== 'student' && !privileged(course, user)) {
      throw serviceError('FORBIDDEN', 'Bạn không có quyền xem tiến độ khóa học.', 403);
    }
    if ((user.role === 'student' && hasSubject) || (privileged(course, user) && !hasSubject)) {
      throw serviceError('INVALID_REQUEST', 'studentId không phù hợp với vai trò người gọi.');
    }
    const studentId = user.role === 'student' ? user.id : query.studentId;
    const enrollment = (await client.query(`SELECT e.status FROM enrollments e
      JOIN users u ON u.id=e.student_id AND u.role='student'
      WHERE e.course_id=$1 AND e.student_id=$2 AND e.status IN ('active','completed')`,
    [courseId, studentId])).rows[0];
    if (!enrollment) {
      if (user.role === 'student') throw serviceError('FORBIDDEN', 'Bạn chưa ghi danh khóa học này.', 403);
      throw serviceError('NOT_FOUND', 'Không tìm thấy học viên trong khóa học.', 404);
    }
    return { courseId, studentId, enrollmentStatus: enrollment.status,
      courseProgress: await summary(client, courseId, studentId) };
  });
}

module.exports = { readLesson, readCourseProgress };
