const { assertUuid, serviceError } = require('./course.service');
const { transaction } = require('./transaction');
const { syncEnrollment } = require('./course-summary.service');
const { hasPassed, submissionPassedSql } = require('./quiz-grading.service');
const fail = (message, code = 'INVALID_QUIZ', status = 400) => { throw serviceError(code, message, status); };
const object = v => v && typeof v === 'object' && !Array.isArray(v);
function text(value, max = 255) {
    if (typeof value !== 'string' || !value.trim() || value.length > max)
        fail('Nội dung không hợp lệ.');
    return value.trim();
}
function validateDefinition(body) {
    if (!object(body))
        fail('Quiz phải là object.');
    const title = text(body.title);
    if (!Number.isInteger(body.maxAttempts) || body.maxAttempts < 1 || body.maxAttempts > 2147483647)
        fail('maxAttempts không hợp lệ.');
    if (!Array.isArray(body.questions) || body.questions.length > 100)
        fail('questions phải là mảng tối đa 100 câu.');
    const questions = body.questions.map(q => {
        if (!object(q) || !['single', 'multiple'].includes(q.type) || !Number.isInteger(q.points) || q.points < 1 || q.points > 999)
            fail('Câu hỏi không hợp lệ.');
        if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 20)
            fail('Câu hỏi cần 2–20 lựa chọn.');
        const options = q.options.map(o => {
            if (!object(o) || typeof o.isCorrect !== 'boolean')
                fail('Đáp án không hợp lệ.');
            return { text: text(o.text, 500), isCorrect: o.isCorrect };
        });
        const correct = options.filter(o => o.isCorrect).length;
        if (!correct || (q.type === 'single' && correct !== 1))
            fail('Số đáp án đúng không hợp lệ.');
        return { text: text(q.text, 10000), type: q.type, points: q.points, options };
    });
    return { title, maxAttempts: body.maxAttempts, questions };
}
async function context(db, id, lock = false) {
    assertUuid(id, 'quizId');
    // Acquire the parent separately: a multi-table FOR UPDATE may lock child rows first.
    // All writers use course -> content -> enrollment -> submission to avoid delete/start deadlocks.
    if (lock)
        await db.query(`SELECT c.id FROM courses c JOIN modules m ON m.course_id=c.id
      JOIN lessons l ON l.module_id=m.id JOIN quizzes q ON q.lesson_id=l.id
      WHERE q.id=$1 FOR UPDATE OF c`, [id]);
    const row = (await db.query(`SELECT q.*,l.type AS lesson_type,m.course_id,c.instructor_id,c.status AS course_status
    FROM quizzes q JOIN lessons l ON l.id=q.lesson_id JOIN modules m ON m.id=l.module_id JOIN courses c ON c.id=m.course_id
    WHERE q.id=$1 ${lock ? 'FOR UPDATE OF c,l,q' : ''}`, [id])).rows[0];
    if (!row)
        fail('Không tìm thấy quiz.', 'NOT_FOUND', 404);
    return row;
}
function author(row, user) {
    if (user.role !== 'admin' && !(user.role === 'instructor' && user.id === row.instructor_id))
        fail('Không có quyền sửa quiz.', 'FORBIDDEN', 403);
}
async function learner(db, row, user, lock = false) {
    if (user.role !== 'student')
        fail('Chỉ student được làm bài.', 'FORBIDDEN', 403);
    if (row.course_status !== 'published' || row.status !== 'published' || row.lesson_type !== 'quiz')
        fail('Không tìm thấy quiz.', 'NOT_FOUND', 404);
    const e = (await db.query(`SELECT status FROM enrollments WHERE course_id=$1 AND student_id=$2 ${lock ? 'FOR UPDATE' : ''}`, [row.course_id, user.id])).rows[0];
    if (!e || !['active', 'completed'].includes(e.status))
        fail('Chưa enroll hợp lệ.', 'FORBIDDEN', 403);
}
async function questions(db, id) {
    const rows = (await db.query('SELECT id,text,type,points,order_index FROM questions WHERE quiz_id=$1 ORDER BY order_index,id', [id])).rows;
    if (!rows.length)
        return [];
    const options = (await db.query('SELECT id,question_id,text,is_correct FROM options WHERE question_id=ANY($1::uuid[]) ORDER BY id', [rows.map(r => r.id)])).rows;
    return rows.map(r => ({ id: r.id, text: r.text, type: r.type, points: r.points, orderIndex: r.order_index,
        options: options.filter(o => o.question_id === r.id).map(o => ({ id: o.id, text: o.text, isCorrect: o.is_correct })) }));
}
function sanitizeQuestions(rows, reveal) { return rows.map(q => ({ ...q, options: q.options.map(o => reveal ? o : { id: o.id, text: o.text }) })); }
async function definition(db, row, reveal) { return { id: row.id, lessonId: row.lesson_id, title: row.title, maxAttempts: row.max_attempts, status: row.status, questions: sanitizeQuestions(await questions(db, row.id), reveal) }; }
async function create(db, lessonId, body, user) {
    assertUuid(lessonId, 'lessonId');
    const input = validateDefinition(body);
    return transaction(db, async (c) => {
        await c.query(`SELECT c.id FROM courses c JOIN modules m ON m.course_id=c.id
          JOIN lessons l ON l.module_id=m.id WHERE l.id=$1 FOR UPDATE OF c`, [lessonId]);
        const l = (await c.query(`SELECT l.type,c.instructor_id FROM lessons l JOIN modules m ON m.id=l.module_id
      JOIN courses c ON c.id=m.course_id WHERE l.id=$1 FOR UPDATE OF c,l`, [lessonId])).rows[0];
        if (!l)
            fail('Không tìm thấy lesson.', 'NOT_FOUND', 404);
        author(l, user);
        if (l.type !== 'quiz')
            fail('Lesson phải có type quiz.');
        if ((await c.query('SELECT id FROM quizzes WHERE lesson_id=$1', [lessonId])).rows.length)
            fail('Lesson đã có quiz.', 'QUIZ_EXISTS', 409);
        const row = (await c.query('INSERT INTO quizzes(lesson_id,title,max_attempts) VALUES($1,$2,$3) RETURNING *', [lessonId, input.title, input.maxAttempts])).rows[0];
        await saveQuestions(c, row.id, input.questions);
        return definition(c, row, true);
    });
}
async function saveQuestions(c, id, items) {
    for (const [i, q] of items.entries()) {
        const row = (await c.query('INSERT INTO questions(quiz_id,text,type,points,order_index) VALUES($1,$2,$3,$4,$5) RETURNING id', [id, q.text, q.type, q.points, i])).rows[0];
        for (const o of q.options)
            await c.query('INSERT INTO options(question_id,text,is_correct) VALUES($1,$2,$3)', [row.id, o.text, o.isCorrect]);
    }
}
async function mutate(db, id, body, user, action) {
    const input = action === 'update' ? validateDefinition(body) : null;
    return transaction(db, async (c) => {
        const row = await context(c, id, true);
        author(row, user);
        if ((await c.query('SELECT 1 FROM submissions WHERE quiz_id=$1 LIMIT 1', [id])).rows.length)
            fail('Đề đã có lượt làm.', 'QUIZ_LOCKED', 409);
        if (action === 'delete') {
            await c.query('DELETE FROM quizzes WHERE id=$1', [id]);
            return;
        }
        if (action === 'update') {
            await c.query('DELETE FROM questions WHERE quiz_id=$1', [id]);
            await saveQuestions(c, id, input.questions);
            Object.assign(row, (await c.query("UPDATE quizzes SET title=$2,max_attempts=$3,status='draft' WHERE id=$1 RETURNING *", [id, input.title, input.maxAttempts])).rows[0]);
        }
        else {
            const qs = await questions(c, id);
            if (!qs.length)
                fail('Quiz rỗng không được publish.');
            validateDefinition({ title: row.title, maxAttempts: row.max_attempts, questions: qs });
            if (row.lesson_type !== 'quiz')
                fail('Lesson phải có type quiz.');
            row.status = 'published';
            await c.query("UPDATE quizzes SET status='published' WHERE id=$1", [id]);
        }
        return definition(c, row, true);
    });
}
async function read(db, id, user) {
    const row = await context(db, id);
    const privileged = user.role === 'admin' || (user.role === 'instructor' && user.id === row.instructor_id);
    if (!privileged)
        await learner(db, row, user);
    return definition(db, row, privileged);
}
function attemptDto(s) { return { id: s.id, quizId: s.quiz_id, attemptNo: s.attempt_no, status: s.status, score: s.score === null ? null : Number(s.score), submittedAt: s.submitted_at }; }
async function start(db, id, user) {
    return transaction(db, async (c) => {
        const row = await context(c, id, true);
        await learner(c, row, user, true);
        const prior = (await c.query('SELECT * FROM submissions WHERE quiz_id=$1 AND student_id=$2 ORDER BY attempt_no', [id, user.id])).rows;
        const active = prior.find(s => s.status === 'in_progress');
        if (active)
            return { created: false, attempt: attemptDto(active) };
        if (prior.length >= row.max_attempts)
            fail('Đã hết lượt làm bài.', 'ATTEMPTS_EXHAUSTED', 403);
        const s = (await c.query('INSERT INTO submissions(quiz_id,student_id,attempt_no) VALUES($1,$2,$3) RETURNING *', [id, user.id, prior.length + 1])).rows[0];
        return { created: true, attempt: attemptDto(s) };
    });
}
function canonicalAnswers(body, qs) {
    if (!object(body) || !Array.isArray(body.answers) || body.answers.length > qs.length)
        fail('answers không hợp lệ.', 'INVALID_ANSWERS');
    const seen = new Set();
    const selected = new Map();
    for (const a of body.answers) {
        if (!object(a) || typeof a.questionId !== 'string' || !Array.isArray(a.selectedOptionIds))
            fail('Đáp án không hợp lệ.', 'INVALID_ANSWERS');
        const q = qs.find(q => q.id === a.questionId);
        if (!q || seen.has(q.id) || new Set(a.selectedOptionIds).size !== a.selectedOptionIds.length ||
            (q.type === 'single' && a.selectedOptionIds.length > 1) || a.selectedOptionIds.some(id => !q.options.some(o => o.id === id)))
            fail('Question/option không hợp lệ hoặc trùng.', 'INVALID_ANSWERS');
        seen.add(q.id);
        selected.set(q.id, [...a.selectedOptionIds].sort());
    }
    return qs.map(q => ({ questionId: q.id, selectedOptionIds: selected.get(q.id) || [] })).sort((a, b) => a.questionId.localeCompare(b.questionId));
}
async function savedAnswers(c, id) {
    return (await c.query(`SELECT a.question_id,COALESCE(array_agg(ao.option_id::text ORDER BY ao.option_id) FILTER(WHERE ao.option_id IS NOT NULL),'{}') AS ids,
    a.awarded_points FROM answers a LEFT JOIN answer_options ao ON ao.answer_id=a.id
    WHERE a.submission_id=$1 GROUP BY a.id ORDER BY a.question_id`, [id])).rows;
}
async function result(c, s, row, user) {
    const privileged = user.role === 'admin' || (user.role === 'instructor' && user.id === row.instructor_id);
    if (!privileged && (user.role !== 'student' || user.id !== s.student_id))
        fail('Không có quyền xem bài nộp.', 'FORBIDDEN', 403);
    if (!privileged)
        await learner(c, row, user);
    const all = (await c.query(`SELECT s.id,s.status,${submissionPassedSql} AS passed
        FROM submissions s WHERE s.quiz_id=$1 AND s.student_id=$2`, [row.id, s.student_id])).rows;
    const reveal = privileged || all.some(a => a.passed) ||
        (all.length >= row.max_attempts && !all.some(a => a.status === 'in_progress'));
    const qs = await questions(c, row.id);
    const answers = await savedAnswers(c, s.id);
    return { ...attemptDto(s), passed: s.status === 'submitted' ? all.find(a => a.id === s.id).passed : null,
        answersRevealed: reveal, questions: sanitizeQuestions(qs, reveal),
        answers: answers.map(a => ({ questionId: a.question_id, selectedOptionIds: a.ids, ...(reveal ? { awardedPoints: Number(a.awarded_points) } : {}) })) };
}
async function submit(db, id, body, user) {
    assertUuid(id, 'submissionId');
    return transaction(db, async (c) => {
        const lookup = (await c.query('SELECT quiz_id,student_id FROM submissions WHERE id=$1', [id])).rows[0];
        if (!lookup)
            fail('Không tìm thấy bài làm.', 'NOT_FOUND', 404);
        if (user.role !== 'student' || lookup.student_id !== user.id)
            fail('Không có quyền nộp bài.', 'FORBIDDEN', 403);
        const row = await context(c, lookup.quiz_id, true);
        await learner(c, row, user, true);
        const s = (await c.query('SELECT * FROM submissions WHERE id=$1 FOR UPDATE', [id])).rows[0];
        const qs = await questions(c, row.id);
        const normalized = canonicalAnswers(body, qs);
        if (s.status === 'submitted') {
            const old = canonicalAnswers({ answers: (await savedAnswers(c, id)).map(a => ({ questionId: a.question_id, selectedOptionIds: a.ids })) }, qs);
            if (JSON.stringify(old) !== JSON.stringify(normalized))
                fail('Không được sửa bài đã nộp.', 'SUBMISSION_LOCKED', 409);
            return result(c, s, row, user);
        }
        let earned = 0, total = 0;
        for (const a of normalized) {
            const q = qs.find(q => q.id === a.questionId);
            const correct = q.options.filter(o => o.isCorrect).map(o => o.id).sort();
            const points = JSON.stringify(correct) === JSON.stringify(a.selectedOptionIds) ? q.points : 0;
            earned += points;
            total += q.points;
            const answer = (await c.query('INSERT INTO answers(submission_id,question_id,awarded_points) VALUES($1,$2,$3) RETURNING id', [id, q.id, points])).rows[0];
            for (const optionId of a.selectedOptionIds)
                await c.query('INSERT INTO answer_options(answer_id,option_id) VALUES($1,$2)', [answer.id, optionId]);
        }
        if (!total)
            fail('Đề không có câu hỏi hợp lệ.');
        const score = Math.round(earned * 10000 / total) / 100;
        const passed = hasPassed(earned, total);
        const saved = (await c.query("UPDATE submissions SET status='submitted',score=$2,submitted_at=clock_timestamp() WHERE id=$1 RETURNING *", [id, score])).rows[0];
        await c.query(`INSERT INTO lesson_progress(student_id,lesson_id,percent,completed,last_position,updated_at)
      VALUES($1,$2,$3,$4,0,clock_timestamp()) ON CONFLICT(student_id,lesson_id) DO UPDATE
      SET percent=GREATEST(lesson_progress.percent,EXCLUDED.percent),completed=lesson_progress.completed OR EXCLUDED.completed,
      updated_at=clock_timestamp()`, [user.id, row.lesson_id, passed ? 100 : 0, passed]);
        await syncEnrollment(c, row.course_id, user.id);
        return result(c, saved, row, user);
    });
}
async function getResult(db, id, user) {
    assertUuid(id, 'submissionId');
    const s = (await db.query('SELECT * FROM submissions WHERE id=$1', [id])).rows[0];
    if (!s)
        fail('Không tìm thấy bài làm.', 'NOT_FOUND', 404);
    return result(db, s, await context(db, s.quiz_id), user);
}
async function history(db, id, user, page, limit) {
    const row = await context(db, id);
    await learner(db, row, user);
    const total = (await db.query('SELECT count(*)::int AS total FROM submissions WHERE quiz_id=$1 AND student_id=$2', [id, user.id])).rows[0].total;
    const rows = (await db.query('SELECT * FROM submissions WHERE quiz_id=$1 AND student_id=$2 ORDER BY attempt_no DESC LIMIT $3 OFFSET $4', [id, user.id, limit, (page - 1) * limit])).rows;
    return { items: rows.map(attemptDto), page, limit, total };
}
module.exports = { create, mutate, read, start, submit, getResult, history, validateDefinition, canonicalAnswers };
