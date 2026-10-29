const { randomBytes } = require('node:crypto');
const { hashPassword } = require('../../services/password.service');
const { transaction } = require('../../services/transaction');
const fail = () => { throw new Error('S6_FIXTURE_CONFLICT'); };
async function createTechnicalFixture(db, { tag, sourceSha = null }) {
    if (!/^[A-Z0-9_-]{1,40}$/.test(tag || '')) throw new Error('S6_INVALID_FIXTURE_TAG');
    return transaction(db, async client => {
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', ['s6-fixture:' + tag]);
        const labels = ['owner', 'student.a', 'student.b', 'student.c'];
        const emails = labels.map(label => `${label}.${tag.toLowerCase()}@example.test`);
        const titles = ['Cold-start', 'In-progress', 'Benchmark'].map(label => `[${tag}] ${label}`);
        let accounts = (await client.query('SELECT id,email,role,status FROM users WHERE email=ANY($1::text[])', [emails])).rows;
        const credentials = [];
        const created = accounts.length === 0;
        if (created) {
            for (let i = 0; i < emails.length; i++) {
                const password = randomBytes(18).toString('hex');
                const row = (await client.query(`INSERT INTO users(name,email,password_hash,role,status)
                    VALUES($1,$2,$3,$4,'active') RETURNING id,email,role,status`,
                    [`[${tag}] ${labels[i]}`, emails[i], await hashPassword(password), i === 0 ? 'instructor' : 'student'])).rows[0];
                accounts.push(row); credentials.push({ email: row.email, password, role: row.role });
            }
        } else if (accounts.length !== emails.length) fail();
        accounts.sort((a, b) => emails.indexOf(a.email) - emails.indexOf(b.email));
        if (accounts.some((row, i) => row.status !== 'active' || row.role !== (i === 0 ? 'instructor' : 'student'))) fail();
        let courses = (await client.query('SELECT id,title FROM courses WHERE instructor_id=$1 AND title=ANY($2::text[])',
            [accounts[0].id, titles])).rows;
        if (created) {
            if (courses.length) fail();
            for (const title of titles) courses.push((await client.query(`INSERT INTO courses(instructor_id,title,status)
                VALUES($1,$2,'published') RETURNING id,title`, [accounts[0].id, title])).rows[0]);
            courses.sort((a, b) => titles.indexOf(a.title) - titles.indexOf(b.title));
            for (let caseIndex = 1; caseIndex <= 2; caseIndex++) {
                const course = courses[caseIndex];
                for (const account of accounts.slice(1, caseIndex === 1 ? 3 : 4))
                    await client.query('INSERT INTO enrollments(student_id,course_id) VALUES($1,$2)', [account.id, course.id]);
                const module = (await client.query("INSERT INTO modules(course_id,title,order_index) VALUES($1,'Module',0) RETURNING id", [course.id])).rows[0].id;
                const videoLesson = (await client.query("INSERT INTO lessons(module_id,title,type,order_index,required) VALUES($1,'Video','video',0,$2) RETURNING id", [module, caseIndex === 1])).rows[0].id;
                const video = (await client.query(`INSERT INTO video_assets(lesson_id,storage_url,duration,status)
                    VALUES($1,'https://res.cloudinary.com/pqgdqvqx/video/upload/v1793025904/lesson-120s.mp4',120,'ready') RETURNING id`, [videoLesson])).rows[0].id;
                const quizzes = [];
                for (let i = 0; i < (caseIndex === 1 ? 1 : 2); i++) {
                    const lesson = (await client.query("INSERT INTO lessons(module_id,title,type,order_index) VALUES($1,$2,'quiz',$3) RETURNING id", [module, `Quiz ${i + 1}`, i + 1])).rows[0].id;
                    const id = (await client.query("INSERT INTO quizzes(lesson_id,title,status,max_attempts) VALUES($1,$2,'published',3) RETURNING id", [lesson, `Quiz ${i + 1}`])).rows[0].id;
                    const questions = [];
                    for (let questionIndex = 0; questionIndex < 2; questionIndex++) {
                        const question = (await client.query("INSERT INTO questions(quiz_id,text,points,order_index) VALUES($1,$2,1,$3) RETURNING id", [id, `Question ${questionIndex + 1}`, questionIndex])).rows[0].id;
                        const choices = [];
                        for (const correct of [true, false]) choices.push((await client.query('INSERT INTO options(question_id,text,is_correct) VALUES($1,$2,$3) RETURNING id', [question, correct ? 'Correct' : 'Incorrect', correct])).rows[0].id);
                        questions.push({ id: question, choices });
                    }
                    quizzes.push({ id, lesson, questions });
                }
                if (caseIndex === 1) {
                    await client.query('INSERT INTO lesson_progress(student_id,lesson_id,percent,completed,last_position) VALUES($1,$2,89.17,false,107)', [accounts[1].id, videoLesson]);
                } else {
                    // Synthetic inputs for DB verification, not measured user activity.
                    const attempts = [[1, 1, 1, 50], [1, 0, 1, 100], [1, 0, 2, 0], [2, 0, 1, 100], [2, 1, 1, 100]];
                    const base = Date.now();
                    for (let i = 0; i < attempts.length; i++) {
                        const [accountIndex, quizIndex, attempt, score] = attempts[i];
                        const quiz = quizzes[quizIndex];
                        const submission = (await client.query(`INSERT INTO submissions(quiz_id,student_id,attempt_no,status,score,submitted_at)
                            VALUES($1,$2,$3,'submitted',$4,$5::timestamptz AT TIME ZONE 'UTC') RETURNING id`,
                            [quiz.id, accounts[accountIndex].id, attempt, score, new Date(base - (attempts.length - i) * 1000).toISOString()])).rows[0].id;
                        for (let questionIndex = 0; questionIndex < quiz.questions.length; questionIndex++) {
                            const question = quiz.questions[questionIndex], correct = questionIndex < score / 50;
                            const choice = question.choices[correct ? 0 : 1];
                            const answer = (await client.query('INSERT INTO answers(submission_id,question_id,selected_option_id,awarded_points) VALUES($1,$2,$3,$4) RETURNING id', [submission, question.id, choice, correct ? 1 : 0])).rows[0].id;
                            await client.query('INSERT INTO answer_options(answer_id,option_id) VALUES($1,$2)', [answer, choice]);
                        }
                    }
                    for (const [accountIndex, quizIndex, percent, completed] of [[1, 0, 100, true], [1, 1, 50, false], [2, 0, 100, true], [2, 1, 100, true]])
                        await client.query('INSERT INTO lesson_progress(student_id,lesson_id,percent,completed) VALUES($1,$2,$3,$4)', [accounts[accountIndex].id, quizzes[quizIndex].lesson, percent, completed]);
                    for (const counter of [30, 10]) await client.query(`INSERT INTO watch_sessions(student_id,video_id,started_at,tracking_started_at,session_watch_seconds,max_position)
                        VALUES($1,$2,clock_timestamp() AT TIME ZONE 'UTC',clock_timestamp()-interval '120 seconds',$3,108)`, [accounts[1].id, video, counter]);
                    await client.query("INSERT INTO watch_sessions(student_id,video_id,started_at,max_position) VALUES($1,$2,'2026-10-01 12:00:00',120)", [accounts[1].id, video]);
                }
            }
        } else if (courses.length !== 3 || courses.some(course => !titles.includes(course.title))) fail();
        courses.sort((a, b) => titles.indexOf(a.title) - titles.indexOf(b.title));
        const expected = [
            { totalStudents: 0, submittedStudentQuizPairs: 0, averageScore: null, passRate: null, completionRate: null, totalWatchTime: null },
            { totalStudents: 2, submittedStudentQuizPairs: 0, averageScore: null, passRate: null, completionRate: 0, totalWatchTime: null },
            { totalStudents: 3, submittedStudentQuizPairs: 4, averageScore: 87.5, passRate: 75, completionRate: 33.33, totalWatchTime: 40 },
        ];
        const cases = [];
        for (let i = 0; i < courses.length; i++) {
            const course = courses[i];
            const enrollment = (await client.query('SELECT id,student_id,status FROM enrollments WHERE course_id=$1 ORDER BY student_id', [course.id])).rows;
            const lessons = (await client.query(`SELECT l.id,l.type,v.id AS video_asset_id,q.id AS quiz_id FROM lessons l
                JOIN modules m ON m.id=l.module_id LEFT JOIN video_assets v ON v.lesson_id=l.id
                LEFT JOIN quizzes q ON q.lesson_id=l.id WHERE m.course_id=$1 ORDER BY l.order_index,l.id`, [course.id])).rows;
            cases.push({ courseId: course.id, title: course.title, enrollment, lessons, initialSyntheticExpected: expected[i] });
        }
        const environment = (await client.query('SELECT current_database() AS database,current_schema() AS schema,current_user AS operator,clock_timestamp() AS recorded_at')).rows[0];
        return { credentials, safeReport: { status: created ? 'CREATED' : 'REUSED', tag, sourceSha, environment,
            kind: 'technical_fixture_not_official_M5_dataset', syntheticWatchCounters: true,
            expectedApplies: 'Initial synthetic state only; reused fixtures preserve any later QA activity',
            accounts, cases } };
    });
}
module.exports = { createTechnicalFixture };
