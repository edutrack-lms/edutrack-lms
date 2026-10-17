const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function serviceError(code, message, status = 400) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

function assertUuid(value, name = 'id') {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    throw serviceError('INVALID_UUID', `${name} không hợp lệ.`, 400);
  }
}

function validateText(value, name, max = 255, required = true) {
  if (!required && value === undefined) return undefined;
  if (typeof value !== 'string' || (required && value.trim() === '') || value.length > max) {
    throw serviceError('INVALID_REQUEST', `${name} không hợp lệ.`, 400);
  }
  return value.trim();
}

function validateCourseInput(body, partial = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw serviceError('INVALID_REQUEST', 'Dữ liệu khóa học không hợp lệ.');
  }
  const input = {};
  if (!partial || body.title !== undefined) input.title = validateText(body.title, 'title');
  if (body.description !== undefined) input.description = validateText(body.description, 'description', 10000, false);
  if (body.category !== undefined) input.category = validateText(body.category, 'category', 100, false);
  if (body.status !== undefined) {
    if (!['draft', 'published'].includes(body.status)) {
      throw serviceError('INVALID_REQUEST', 'status phải là draft hoặc published.');
    }
    input.status = body.status;
  }
  if (partial && Object.keys(input).length === 0) {
    throw serviceError('INVALID_REQUEST', 'Ít nhất một trường cần được cập nhật.');
  }
  return input;
}

function validateContentInput(body, partial, lesson = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw serviceError('INVALID_REQUEST', 'Dữ liệu nội dung không hợp lệ.');
  }
  const input = {};
  if (!partial || body.title !== undefined) input.title = validateText(body.title, 'title');
  if (body.orderIndex !== undefined || !partial) {
    if (!Number.isInteger(body.orderIndex) || body.orderIndex < 0) {
      throw serviceError('INVALID_REQUEST', 'orderIndex phải là số nguyên không âm.');
    }
    input.orderIndex = body.orderIndex;
  }
  if (lesson) {
    if (!partial || body.type !== undefined) {
      if (!['video', 'quiz'].includes(body.type)) {
        throw serviceError('INVALID_REQUEST', 'type phải là video hoặc quiz.');
      }
      input.type = body.type;
    }
    if (body.required !== undefined) {
      if (typeof body.required !== 'boolean') throw serviceError('INVALID_REQUEST', 'required phải là boolean.');
      input.required = body.required;
    }
    if (body.content !== undefined) input.content = validateText(body.content, 'content', 100000, false);
    if (body.contentUrl !== undefined) input.contentUrl = validateText(body.contentUrl, 'contentUrl', 2000, false);
  }
  if (Object.keys(input).length === 0) {
    throw serviceError('INVALID_REQUEST', 'Ít nhất một trường cần được cập nhật.');
  }
  return input;
}

function mapCourse(row) {
  return {
    id: row.id,
    instructorId: row.instructor_id,
    title: row.title,
    description: row.description,
    category: row.category,
    status: row.status,
    createdAt: row.created_at
  };
}

function mapModule(row) {
  return { id: row.id, courseId: row.course_id, title: row.title, orderIndex: row.order_index };
}

function mapLesson(row, includeContent = false) {
  const lesson = {
    id: row.id,
    moduleId: row.module_id,
    title: row.title,
    type: row.type,
    orderIndex: row.order_index,
    required: row.required
  };
  if (includeContent) {
    lesson.content = row.content ?? null;
    lesson.contentUrl = row.content_url ?? null;
  }
  return lesson;
}

async function listPublishedCourses(db, page, limit, category) {
  const offset = (page - 1) * limit;
  const params = category ? [category, limit, offset] : [limit, offset];
  const filter = category ? 'AND category = $1' : '';
  const count = await db.query(`SELECT COUNT(*)::int AS total FROM courses WHERE status = 'published' ${filter}`, category ? [category] : []);
  const rows = await db.query(
    `SELECT id, instructor_id, title, description, category, status, created_at
     FROM courses WHERE status = 'published' ${filter}
     ORDER BY created_at DESC LIMIT $${category ? 2 : 1} OFFSET $${category ? 3 : 2}`,
    params
  );
  return { items: rows.rows.map(mapCourse), page, limit, total: count.rows[0].total };
}

async function findCourse(db, courseId) {
  assertUuid(courseId, 'courseId');
  const result = await db.query(
    `SELECT id, instructor_id, title, description, category, status, created_at
     FROM courses WHERE id = $1`, [courseId]
  );
  return result.rows[0] || null;
}

// progressStudentId is supplied only by the route after authentication and
// active/completed enrollment checks, never from query parameters or a body.
async function findCourseWithContent(db, courseId, includeContent, progressStudentId = null) {
  const course = await findCourse(db, courseId);
  if (!course) return null;
  const modules = await db.query(
    `SELECT id, course_id, title, order_index FROM modules WHERE course_id = $1 ORDER BY order_index, id`, [courseId]
  );
  const moduleItems = [];
  for (const moduleRow of modules.rows) {
    const lessons = await db.query(
      `SELECT id, module_id, title, type, order_index, required, content, content_url
       FROM lessons WHERE module_id = $1 ORDER BY order_index, id`, [moduleRow.id]
    );
    moduleItems.push({
      ...mapModule(moduleRow),
      lessons: lessons.rows.map((row) => {
        const lesson = mapLesson(row, includeContent);
        // D1: never fall back to the legacy URL, even without a ready asset.
        if (row.type === 'video') delete lesson.contentUrl;
        return { ...lesson, videoAsset: null, videoStatus: null, progress: null };
      })
    });
  }

  // Only authorized readers may load video data. Batch across the whole course
  // rather than adding one metadata query for every lesson.
  const videoLessons = moduleItems.flatMap((module) => module.lessons)
    .filter((lesson) => lesson.type === 'video');
  if (includeContent && videoLessons.length) {
    const assets = await db.query(
      `SELECT id, lesson_id, storage_url, duration, status
       FROM video_assets WHERE lesson_id = ANY($1::uuid[])`,
      [videoLessons.map((lesson) => lesson.id)]
    );
    const byLesson = new Map(assets.rows.map((asset) => [asset.lesson_id, asset]));
    for (const lesson of videoLessons) {
      const asset = byLesson.get(lesson.id);
      lesson.videoStatus = asset?.status ?? null;
      if (asset?.status === 'ready') {
        lesson.videoAsset = {
          id: asset.id,
          lessonId: asset.lesson_id,
          storageUrl: asset.storage_url,
          duration: asset.duration,
          status: asset.status
        };
      }
    }
  }
  const allLessons = moduleItems.flatMap(module => module.lessons);
  if (includeContent && progressStudentId && allLessons.length) {
    const progress = await db.query(
      `SELECT lesson_id, percent, completed, last_position
       FROM lesson_progress WHERE student_id = $1 AND lesson_id = ANY($2::uuid[])`,
      [progressStudentId, allLessons.map((lesson) => lesson.id)]
    );
    const byLesson = new Map(progress.rows.map((row) => [row.lesson_id, row]));
    for (const lesson of allLessons) {
      const saved = byLesson.get(lesson.id);
      if (saved) {
        // DECIMAL is returned as a string by pg. Do not recompute completion
        // or derive resume from percent: last_position may decrease on replay.
        lesson.progress = {
          percent: Number(saved.percent),
          completed: saved.completed,
          lastPosition: saved.last_position
        };
      }
    }
  }
  const courseProgress = includeContent && progressStudentId ? await require('./course-summary.service').summary(db, courseId, progressStudentId) : null;
  const quizLessons = allLessons.filter(l => l.type === 'quiz');
  if (includeContent && quizLessons.length) {
    const quizzes = (await db.query('SELECT id,lesson_id,status FROM quizzes WHERE lesson_id=ANY($1::uuid[])', [quizLessons.map(l=>l.id)])).rows;
    for (const l of quizLessons) { const q=quizzes.find(q=>q.lesson_id===l.id); l.quizId=q?.id??null; l.quizStatus=q?.status??null; }
  }
  return { ...mapCourse(course), modules: moduleItems, courseProgress };
}

async function isCourseEnrolled(db, courseId, studentId) {
  const result = await db.query(
    `SELECT 1
     FROM enrollments
     WHERE course_id = $1 AND student_id = $2 AND status IN ('active', 'completed')
     LIMIT 1`,
    [courseId, studentId]
  );
  return Boolean(result.rows[0]);
}

async function createCourse(db, userId, input) {
  const result = await db.query(
    `INSERT INTO courses (instructor_id, title, description, category, status)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, instructor_id, title, description, category, status, created_at`,
    [userId, input.title, input.description ?? null, input.category ?? null, input.status ?? 'draft']
  );
  return mapCourse(result.rows[0]);
}

function mapEnrollment(row) {
  return {
    id: row.id,
    studentId: row.student_id,
    courseId: row.course_id,
    status: row.status,
    enrolledAt: row.enrolled_at
  };
}

async function enrollCourse(db, courseId, studentId) {
  assertUuid(courseId, 'courseId');
  const courseResult = await db.query(
    `SELECT id FROM courses WHERE id = $1 AND status = 'published'`,
    [courseId]
  );
  if (!courseResult.rows[0]) {
    throw serviceError('NOT_FOUND', 'Không tìm thấy khóa học.', 404);
  }

  try {
    const result = await db.query(
      `INSERT INTO enrollments (student_id, course_id, status)
       VALUES ($1, $2, 'active')
       RETURNING id, student_id, course_id, status, enrolled_at`,
      [studentId, courseId]
    );
    return mapEnrollment(result.rows[0]);
  } catch (error) {
    if (error && error.code === '23505') {
      throw serviceError('ALREADY_ENROLLED', 'Sinh viên đã đăng ký khóa học này.', 409);
    }
    throw error;
  }
}

async function updateCourse(db, courseId, input) {
  const fields = Object.keys(input);
  const values = fields.map((field) => input[field]);
  const assignments = fields.map((field, index) => `${field} = $${index + 1}`);
  values.push(courseId);
  const result = await db.query(
    `UPDATE courses SET ${assignments.join(', ')}
     WHERE id = $${values.length}
     RETURNING id, instructor_id, title, description, category, status, created_at`, values
  );
  return result.rows[0] ? mapCourse(result.rows[0]) : null;
}

module.exports = {
  assertUuid, validateCourseInput, validateContentInput, findCourse, findCourseWithContent,
  isCourseEnrolled, listPublishedCourses, createCourse, enrollCourse, updateCourse,
  mapModule, mapLesson, serviceError
};
