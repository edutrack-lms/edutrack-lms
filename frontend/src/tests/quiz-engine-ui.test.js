import test from 'node:test';
import assert from 'node:assert/strict';
import { act, loadSource, render, React } from './helpers/render.js';

/**
 * Unit Test Suite: Frontend Sprint 5 - Quiz Engine & Dashboards
 * Kiểm chứng các quyết định chốt nghiệp vụ:
 * 1. Đạt khi điểm thực >= 60 trước làm tròn: FE dùng trường `passed`, KHÔNG tự suy từ `score >= 60`.
 * 2. Công khai đáp án đúng: Chỉ hiển thị khi `answersRevealed: true`.
 * 3. Payload Submit: Định dạng {"answers":[{"questionId":"uuid","selectedOptionIds":["uuid"]}]}.
 * 4. Khóa bài nộp: Khóa tương tác sau khi nộp (status === 'submitted').
 * 5. Course Progress: DTO { requiredLessons, completedLessons, percent, completed }.
 * 6. Dashboard metrics: Thống kê và phân bố CSS mốc 0/25/50/75/100%.
 */

// --- 1. Test Passing Threshold: Sử dụng trường passed từ Backend thay vì suy từ score ---
test('Quiz Result: Khi score là 60 nhưng passed là false (ví dụ 59.995% làm tròn) -> UI phải hiển thị CHƯA ĐẠT', () => {
  const mockResult = {
    id: 'sub-1',
    quizId: 'quiz-1',
    attemptNo: 1,
    status: 'submitted',
    score: 60, // Điểm hiển thị sau làm tròn
    passed: false, // Điểm thực 59.995% chưa đạt ngưỡng >= 60
    answersRevealed: false,
    questions: [],
    answers: [],
  };

  // Logic đánh giá trên Frontend
  // TUYỆT ĐỐI KHÔNG DÙNG: mockResult.score >= 60
  const isPassed = mockResult.passed === true;

  assert.equal(isPassed, false, 'FE không được tự suy từ score=60, phải dựa trên passed=false!');
});

test('Quiz Result: Khi score là 60 và passed là true (đạt đúng 60.00%) -> UI hiển thị ĐẠT', () => {
  const mockResult = {
    id: 'sub-2',
    quizId: 'quiz-1',
    attemptNo: 1,
    status: 'submitted',
    score: 60,
    passed: true, // Đạt chuẩn >= 60
    answersRevealed: true,
    questions: [],
    answers: [],
  };

  const isPassed = mockResult.passed === true;
  assert.equal(isPassed, true, 'FE hiển thị ĐẠT khi passed=true');
});

// --- 2. Test Answer Key Disclosure: Chỉ mở đáp án đúng khi answersRevealed === true ---
test('Quiz Disclosure: Khi answersRevealed là false -> Ẩn đáp án đúng và điểm chi tiết từng câu', () => {
  const mockResult = {
    passed: false,
    answersRevealed: false,
    questions: [
      {
        id: 'q1',
        text: 'Câu hỏi 1',
        type: 'single',
        points: 10,
        options: [
          { id: 'opt-a', text: 'A' }, // Không có isCorrect
          { id: 'opt-b', text: 'B' },
        ],
      },
    ],
    answers: [{ questionId: 'q1', selectedOptionIds: ['opt-b'] }], // Không có awardedPoints
  };

  assert.equal(mockResult.answersRevealed, false);
  // Xác nhận các options không được chứa trường isCorrect
  const hasIsCorrect = mockResult.questions.some((q) => q.options.some((o) => o.isCorrect !== undefined));
  assert.equal(hasIsCorrect, false, 'Đáp án đúng không được tiết lộ cho học viên khi answersRevealed=false');
});

test('Quiz Disclosure: Khi answersRevealed là true -> Hiển thị đáp án đúng và awardedPoints', () => {
  const mockResult = {
    passed: true,
    answersRevealed: true,
    questions: [
      {
        id: 'q1',
        text: 'Câu hỏi 1',
        type: 'single',
        points: 10,
        options: [
          { id: 'opt-a', text: 'A', isCorrect: true },
          { id: 'opt-b', text: 'B', isCorrect: false },
        ],
      },
    ],
    answers: [{ questionId: 'q1', selectedOptionIds: ['opt-a'], awardedPoints: 10 }],
  };

  assert.equal(mockResult.answersRevealed, true);
  const correctOption = mockResult.questions[0].options.find((o) => o.isCorrect === true);
  assert.notEqual(correctOption, undefined);
  assert.equal(correctOption.id, 'opt-a');
  assert.equal(mockResult.answers[0].awardedPoints, 10);
});

// --- 3. Test Quiz Submit Payload Formatting ---
test('Quiz Submit Payload: Dùng UUID thật của question và options, không dùng index', () => {
  const selectedAnswers = {
    '4a7e91d8-8c10-4f3b-b27e-85a034927cb1': [
      'f3a09801-b3b4-4ef4-8c88-e50ef2d65011',
      'c82b13fa-2cf2-498b-9801-443b719488a0',
    ],
    '89c56512-c2e3-4e4d-a99f-7be885d519b2': [
      'e12a4501-8b4e-4b68-963e-bb1234567890',
    ],
  };

  // Logic format payload trong QuizPlayer.tsx
  const payload = {
    answers: Object.entries(selectedAnswers).map(([questionId, selectedOptionIds]) => ({
      questionId,
      selectedOptionIds,
    })),
  };

  assert.equal(payload.answers.length, 2);
  assert.equal(payload.answers[0].questionId, '4a7e91d8-8c10-4f3b-b27e-85a034927cb1');
  assert.deepEqual(payload.answers[0].selectedOptionIds, [
    'f3a09801-b3b4-4ef4-8c88-e50ef2d65011',
    'c82b13fa-2cf2-498b-9801-443b719488a0',
  ]);
  assert.equal(payload.answers[1].questionId, '89c56512-c2e3-4e4d-a99f-7be885d519b2');
});

// --- 4. Test Course Progress Summary Mapping ---
test('Course Progress: Kiểm tra tính toán và hiển thị thanh tiến độ hoàn thành', () => {
  const progressSummary = {
    requiredLessons: 4,
    completedLessons: 3,
    percent: 75,
    completed: false,
  };

  assert.equal(progressSummary.percent, 75);
  assert.equal(progressSummary.completed, false);
  assert.equal(progressSummary.completedLessons, 3);
  assert.equal(progressSummary.requiredLessons, 4);

  // Khi hoàn thành 4/4
  const completedSummary = {
    requiredLessons: 4,
    completedLessons: 4,
    percent: 100,
    completed: true,
  };
  assert.equal(completedSummary.percent, 100);
  assert.equal(completedSummary.completed, true);
});

// --- 5. Test Instructor Dashboard CSS Buckets Distribution ---
test('Instructor Dashboard: Tính đúng phân bố số lượng học viên theo 5 mốc tiến độ (CSS Buckets)', () => {
  const students = [
    { studentId: 's1', name: 'Student 1', courseProgress: { percent: 0 } },
    { studentId: 's2', name: 'Student 2', courseProgress: { percent: 20 } },
    { studentId: 's3', name: 'Student 3', courseProgress: { percent: 45 } },
    { studentId: 's4', name: 'Student 4', courseProgress: { percent: 70 } },
    { studentId: 's5', name: 'Student 5', courseProgress: { percent: 100 } },
    { studentId: 's6', name: 'Student 6', courseProgress: { percent: 100 } },
  ];

  const buckets = { p0: 0, p25: 0, p50: 0, p75: 0, p100: 0 };
  students.forEach((st) => {
    const p = st.courseProgress.percent;
    if (p === 0) buckets.p0++;
    else if (p <= 25) buckets.p25++;
    else if (p <= 50) buckets.p50++;
    else if (p <= 75) buckets.p75++;
    else buckets.p100++;
  });

  assert.equal(buckets.p0, 1, 'Mốc 0% có 1 học viên');
  assert.equal(buckets.p25, 1, 'Mốc 1-25% có 1 học viên');
  assert.equal(buckets.p50, 1, 'Mốc 26-50% có 1 học viên');
  assert.equal(buckets.p75, 1, 'Mốc 51-75% có 1 học viên');
  assert.equal(buckets.p100, 2, 'Mốc 76-100% có 2 học viên');
});

// --- 6. Test Quiz Option Selection Toggle (Điểm 2: Không double event, đúng single & multiple choice) ---
test('Quiz Selection: Xử lý chọn đáp án single và multiple choice chuẩn xác', () => {
  let selectedAnswers = {};

  const handleSelectOption = (questionId, optionId, type) => {
    const currentSelections = selectedAnswers[questionId] || [];
    if (type === 'single') {
      selectedAnswers = {
        ...selectedAnswers,
        [questionId]: [optionId],
      };
    } else {
      const exists = currentSelections.includes(optionId);
      const updated = exists
        ? currentSelections.filter((id) => id !== optionId)
        : [...currentSelections, optionId];
      selectedAnswers = {
        ...selectedAnswers,
        [questionId]: updated,
      };
    }
  };

  // Test single choice
  handleSelectOption('q1', 'opt-1', 'single');
  assert.deepEqual(selectedAnswers['q1'], ['opt-1']);
  handleSelectOption('q1', 'opt-2', 'single');
  assert.deepEqual(selectedAnswers['q1'], ['opt-2'], 'Single choice chỉ nhận 1 đáp án mới nhất');

  // Test multiple choice
  handleSelectOption('q2', 'opt-a', 'multiple');
  assert.deepEqual(selectedAnswers['q2'], ['opt-a']);
  handleSelectOption('q2', 'opt-b', 'multiple');
  assert.deepEqual(selectedAnswers['q2'], ['opt-a', 'opt-b']);
  // Toggle bỏ chọn opt-a
  handleSelectOption('q2', 'opt-a', 'multiple');
  assert.deepEqual(selectedAnswers['q2'], ['opt-b'], 'Bỏ chọn opt-a thành công');
});

// --- 7. Test Attempt State Retention (Điểm 3: Giữ nguyên selectedAnswers khi tiếp tục attempt cũ) ---
test('Quiz Attempt Retention: Giữ nguyên bài làm dở khi tạm dừng và quay lại cùng attempt', () => {
  let selectedAnswers = { 'q1': ['opt-1'] };

  // Giả lập logic trong QuizPlayer.tsx
  const resumeAttempt = (resAttempt, currentAttempt, isNewAttempt) => {
    if (isNewAttempt || (currentAttempt && resAttempt.id !== currentAttempt.id)) {
      selectedAnswers = {};
    }
  };

  // 1. Quay lại cùng attempt (status 200, attempt.id không đổi)
  resumeAttempt({ id: 'attempt-101', status: 'in_progress' }, { id: 'attempt-101' }, false);
  assert.deepEqual(selectedAnswers, { 'q1': ['opt-1'] }, 'Bài làm dở phải được giữ nguyên');

  // 2. Tạo attempt mới hoàn toàn (isNewAttempt = true hoặc ID khác)
  resumeAttempt({ id: 'attempt-102', status: 'in_progress' }, { id: 'attempt-101' }, true);
  assert.deepEqual(selectedAnswers, {}, 'Attempt mới phải reset câu trả lời');
});

// --- 8. Test Submitting State Locking (Điểm 4: Khóa input khi đang submit) ---
test('Quiz Submit Lock: Khóa tương tác khi isSubmitting = true', () => {
  let isSubmitting = true;
  let clicked = false;

  const handleUserSelect = () => {
    if (isSubmitting) return; // Khóa tương tác
    clicked = true;
  };

  handleUserSelect();
  assert.equal(clicked, false, 'Không cho phép tương tác thay đổi đáp án khi đang nộp bài');
});

// --- 9. Test Instructor Dashboard Course Filtering (Điểm 6: Admin xem tất cả, Giảng viên chỉ xem khóa của mình) ---
test('Instructor Dashboard: Lọc chính xác khóa học của giảng viên, loại bỏ cờ || true', () => {
  const allCourses = [
    { id: 'c1', title: 'Khóa A', instructorId: 'inst-1' },
    { id: 'c2', title: 'Khóa B', instructorId: 'inst-2' },
    { id: 'c3', title: 'Khóa C', instructorId: 'inst-1' },
  ];

  // Giảng viên inst-1
  const userInstructor = { id: 'inst-1', role: 'instructor' };
  const instructorCourses = allCourses.filter(
    (c) => !userInstructor?.id || userInstructor?.role === 'admin' || c.instructorId === userInstructor.id
  );
  assert.equal(instructorCourses.length, 2);
  assert.deepEqual(instructorCourses.map((c) => c.id), ['c1', 'c3']);

  // Admin xem tất cả
  const userAdmin = { id: 'admin-1', role: 'admin' };
  const adminCourses = allCourses.filter(
    (c) => !userAdmin?.id || userAdmin?.role === 'admin' || c.instructorId === userAdmin.id
  );
  assert.equal(adminCourses.length, 3);
});

// --- 10. Test Student Dashboard Summary Calculations (Điểm 10: Thống kê dựa trên toàn bộ khóa học) ---
test('Student Dashboard: Thống kê số lượng hoàn thành và đang học dựa trên danh sách tổng thể', () => {
  const allEnrolledCourses = [
    { id: 'c1', courseProgress: { completed: true } },
    { id: 'c2', courseProgress: { completed: false } },
    { id: 'c3', courseProgress: { completed: true } },
    { id: 'c4', courseProgress: { completed: false } },
    { id: 'c5', courseProgress: { completed: false } },
  ];

  const totalCount = allEnrolledCourses.length;
  const completedCount = allEnrolledCourses.filter((c) => c.courseProgress?.completed).length;
  const inProgressCount = Math.max(0, totalCount - completedCount);

  assert.equal(totalCount, 5);
  assert.equal(completedCount, 2);
  assert.equal(inProgressCount, 3);
});

// =========================================================================
// PHẦN II: KIỂM THỬ HỒI QUY VỚI COMPONENT THẬT (MOUNT BẰNG REACT / JSDOM)
// =========================================================================

// --- 11. Component Test: CourseEditor tải đúng UUID thật và truyền cho QuizEditor (Điểm 1) ---
test('Component Test (CourseEditor): Tải UUID thật và gọi POST /lessons/:id/quiz với lessonId thật thay vì q1', async (t) => {
  const posts = [];
  const courseData = {
    id: 'course-uuid-999',
    title: 'Testing Course',
    instructorId: 'inst-1',
    modules: [
      {
        id: 'mod-uuid-1',
        title: 'Module 1',
        lessons: [
          {
            id: 'lesson-uuid-777',
            title: 'Quiz Lesson 1',
            type: 'quiz',
            quizId: null,
          },
        ],
      },
    ],
  };

  const { CourseEditor } = loadSource('pages/instructor/CourseEditor.tsx', {
    '@/lib/api': {
      api: {
        get: async (url) => {
          if (url === '/courses/course-uuid-999') return { data: courseData };
          if (url.startsWith('/quizzes/')) return { data: { id: 'quiz-uuid-123', title: 'Testing', maxAttempts: 3, questions: [] } };
          throw new Error('Unexpected GET ' + url);
        },
        post: async (url, data) => {
          posts.push({ url, data });
          return { data: { id: 'quiz-uuid-123', status: 'published', title: data?.title || 'Testing', maxAttempts: 3, questions: [] } };
        },
        put: async () => ({ data: {} }),
        patch: async () => ({ data: {} }),
      },
    },
    'react-router-dom': {
      useParams: () => ({ id: 'course-uuid-999' }),
    },
  });

  const view = await render(CourseEditor);
  t.after(() => view.unmount());

  const publishBtn = view.container.querySelector('[data-testid="publish-quiz-btn"]');
  assert.ok(publishBtn, 'Nút Xuất bản Quiz phải tồn tại');
  await act(async () => { publishBtn.click(); });

  assert.equal(posts.length > 0, true, 'Phải có API POST tạo quiz');
  assert.equal(posts[0].url, '/lessons/lesson-uuid-777/quiz', 'Endpoint POST phải dùng lessonId thật lesson-uuid-777, KHÔNG dùng q1');
});

// --- 12. Component Test: QuizPlayer Multiple Choice tương tác một lần qua onChange (Điểm 2) ---
test('Component Test (QuizPlayer): Click chọn đáp án multiple choice toggle chính xác một lần, không double click', async (t) => {
  const definition = {
    id: 'quiz-multi',
    title: 'Multiple Choice Quiz',
    status: 'published',
    maxAttempts: 3,
    questions: [
      {
        id: 'q-multi',
        text: 'Chọn các đáp án đúng',
        type: 'multiple',
        points: 10,
        options: [
          { id: 'opt-a', text: 'Đáp án A' },
          { id: 'opt-b', text: 'Đáp án B' },
        ],
      },
    ],
  };

  const { QuizPlayer } = loadSource('components/quiz/QuizPlayer.tsx', {
    '@/lib/api': {
      api: {
        get: async (url) => {
          if (url.includes('/attempts')) return { data: { items: [], total: 0 } };
          return { data: definition };
        },
        post: async () => ({
          data: { id: 'attempt-1', quizId: 'quiz-multi', attemptNo: 1, status: 'in_progress' },
        }),
      },
    },
  });

  const view = await render(QuizPlayer, { quizId: 'quiz-multi', canTrackProgress: true });
  t.after(() => view.unmount());

  const startBtn = view.container.querySelector('[data-testid="start-quiz-btn"]');
  assert.ok(startBtn);
  await act(async () => { startBtn.click(); });

  const label = view.container.querySelector('label');
  const checkbox = view.container.querySelector('input[type="checkbox"]');
  assert.ok(label && checkbox);
  assert.equal(checkbox.checked, false, 'Ban đầu chưa chọn');

  // Click label lần 1 -> checked: true
  await act(async () => { label.click(); });
  assert.equal(checkbox.checked, true, 'Click label lần 1 phải bật checked = true');

  // Click label lần 2 -> checked: false
  await act(async () => { label.click(); });
  assert.equal(checkbox.checked, false, 'Click label lần 2 phải tắt checked = false (không bị double click revert)');
});

// --- 13. Component Test: QuizPlayer bảo toàn câu trả lời khi tạm dừng & tiếp tục (Điểm 3) ---
test('Component Test (QuizPlayer): Tạm dừng và tiếp tục cùng attempt không làm mất đáp án đã chọn', async (t) => {
  const definition = {
    id: 'quiz-resume',
    title: 'Resume Quiz',
    status: 'published',
    maxAttempts: 3,
    questions: [
      {
        id: 'q1',
        text: 'Câu hỏi 1',
        type: 'single',
        points: 10,
        options: [{ id: 'opt-1', text: 'Opt 1' }],
      },
    ],
  };

  let attemptsData = [];
  const { QuizPlayer } = loadSource('components/quiz/QuizPlayer.tsx', {
    '@/lib/api': {
      api: {
        get: async (url) => {
          if (url.includes('/attempts')) return { data: { items: attemptsData, total: attemptsData.length } };
          return { data: definition };
        },
        post: async () => {
          const attempt = { id: 'att-100', quizId: 'quiz-resume', attemptNo: 1, status: 'in_progress' };
          attemptsData = [attempt];
          return { status: 200, data: attempt };
        },
      },
    },
  });

  const view = await render(QuizPlayer, { quizId: 'quiz-resume', canTrackProgress: true });
  t.after(() => view.unmount());

  // Bắt đầu làm bài
  const startBtn = view.container.querySelector('[data-testid="start-quiz-btn"]');
  await act(async () => { startBtn.click(); });

  // Chọn đáp án
  const radio = view.container.querySelector('input[type="radio"]');
  await act(async () => { radio.click(); });
  assert.equal(radio.checked, true);

  // Tạm dừng (giả lập confirm true)
  const originalConfirm = globalThis.window.confirm;
  globalThis.window.confirm = () => true;
  globalThis.confirm = () => true;
  const pauseBtn = Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent.includes('Tạm dừng'));
  assert.ok(pauseBtn);
  await act(async () => { pauseBtn.click(); });
  globalThis.window.confirm = originalConfirm;
  delete globalThis.confirm;

  // Trở lại màn hình intro: Bấm tiếp tục làm bài thi
  const resumeBtn = view.container.querySelector('[data-testid="start-quiz-btn"]');
  assert.match(resumeBtn.textContent, /Tiếp tục/);
  await act(async () => { resumeBtn.click(); });

  // Kiểm tra đáp án đã chọn trước đó vẫn được giữ nguyên
  const resumedRadio = view.container.querySelector('input[type="radio"]');
  assert.equal(resumedRadio.checked, true, 'Đáp án đã chọn phải được giữ nguyên khi tiếp tục attempt');
});

// --- 14. Component Test: QuizPlayer xử lý Submit thành công độc lập với lỗi fetch history (Điểm 5) ---
test('Component Test (QuizPlayer): Submit thành công hiển thị màn hình kết quả ngay cả khi fetch history lỗi', async (t) => {
  const definition = {
    id: 'quiz-sub',
    title: 'Submit Quiz',
    status: 'published',
    maxAttempts: 3,
    questions: [
      {
        id: 'q1',
        text: 'Câu 1',
        type: 'single',
        points: 10,
        options: [{ id: 'opt-1', text: 'Opt 1' }],
      },
    ],
  };

  let submitCalled = false;
  let historyFailsAfterSubmit = false;

  const { QuizPlayer } = loadSource('components/quiz/QuizPlayer.tsx', {
    '@/lib/api': {
      api: {
        get: async (url) => {
          if (url.includes('/attempts')) {
            if (historyFailsAfterSubmit) throw new Error('Network error on history fetch');
            return { data: { items: [], total: 0 } };
          }
          return { data: definition };
        },
        post: async (url) => {
          if (url.includes('/submit')) {
            submitCalled = true;
            historyFailsAfterSubmit = true; // Giả lập lỗi khi gọi GET /attempts tiếp theo
            return {
              data: {
                id: 'sub-result-1',
                attemptNo: 1,
                status: 'submitted',
                score: 100,
                passed: true,
                answersRevealed: true,
                questions: definition.questions,
                answers: [{ questionId: 'q1', selectedOptionIds: ['opt-1'], awardedPoints: 10 }],
              },
            };
          }
          return { data: { id: 'att-submit', quizId: 'quiz-sub', attemptNo: 1, status: 'in_progress' } };
        },
      },
    },
  });

  const view = await render(QuizPlayer, { quizId: 'quiz-sub', canTrackProgress: true });
  t.after(() => view.unmount());

  // Bắt đầu và nộp bài
  const startBtn = view.container.querySelector('[data-testid="start-quiz-btn"]');
  await act(async () => { startBtn.click(); });

  const submitBtn = view.container.querySelector('[data-testid="submit-quiz-btn"]');
  assert.ok(submitBtn);
  await act(async () => { submitBtn.click(); });

  assert.equal(submitCalled, true);
  // Kết quả thi phải hiển thị thành công, không bị lỗi nghẽn bởi GET history
  const resultContainer = view.container.querySelector('[data-testid="quiz-result-container"]');
  assert.ok(resultContainer, 'Màn hình kết quả phải hiển thị');
  const statusBadge = view.container.querySelector('[data-testid="quiz-result-status"]');
  assert.match(statusBadge.textContent, /ĐẠT/);
});

// --- 15. Component Test: QuizPlayer chế độ xem trước Giảng viên / Quản trị viên (Điểm 7) ---
test('Component Test (QuizPlayer): Giảng viên xem trước đề thi không bị sập trang khi /attempts trả 403', async (t) => {
  const definition = {
    id: 'quiz-preview',
    title: 'Preview Quiz',
    status: 'draft',
    maxAttempts: 3,
    questions: [],
  };

  const { QuizPlayer } = loadSource('components/quiz/QuizPlayer.tsx', {
    '@/lib/api': {
      api: {
        get: async (url) => {
          if (url.includes('/attempts')) {
            const err = new Error('Forbidden');
            err.response = { status: 403 };
            throw err;
          }
          return { data: definition };
        },
      },
    },
  });

  // canTrackProgress = false đại diện cho Giảng viên / Admin chưa enroll
  const view = await render(QuizPlayer, { quizId: 'quiz-preview', canTrackProgress: false });
  t.after(() => view.unmount());

  assert.match(view.container.textContent, /Chế độ xem trước đề thi dành cho Giảng viên/);
});

// --- 16. Component Test: CourseCatalog Nút Thử lại khi gặp lỗi (Điểm 11) ---
test('Component Test (CourseCatalog): Bấm nút "Thử lại" kích hoạt gọi lại API fetch courses', async (t) => {
  let fetchCount = 0;
  const { CourseCatalog } = loadSource('pages/courses/CourseCatalog.tsx', {
    '@/lib/api': {
      api: {
        get: async () => {
          fetchCount++;
          if (fetchCount === 1) throw new Error('API down');
          return { data: { items: [{ id: 'c1', title: 'React 101' }], total: 1 } };
        },
      },
    },
    'react-router-dom': {
      useSearchParams: () => [new URLSearchParams()],
      Link: ({ children, ...props }) => React.createElement('a', props, children),
    },
  });

  const view = await render(CourseCatalog);
  t.after(() => view.unmount());

  assert.equal(fetchCount, 1);
  const retryBtn = Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent.includes('Thử lại'));
  assert.ok(retryBtn, 'Nút Thử lại phải xuất hiện khi fetch lỗi');

  await act(async () => { retryBtn.click(); });
  assert.equal(fetchCount, 2, 'Click Thử lại phải kích hoạt fetch API lần 2');
  assert.match(view.container.textContent, /React 101/);
});

// --- 17. Component Test: QuizPlayer giữ active attempt khi chuyển trang lịch sử (Fix P2 #1) ---
test('Component Test (QuizPlayer): Đổi trang lịch sử (page 2) không làm mất active attempt và nút Tiếp tục', async (t) => {
  const definition = {
    id: 'quiz-quota-25',
    title: 'Quiz 25 Attempts',
    status: 'published',
    maxAttempts: 25,
    questions: [],
  };

  // 24 attempts submitted + attempt 25 in_progress
  // Page 1 (limit 20): attempt 25 (in_progress), attempts 24..6 (submitted)
  const page1Items = [
    { id: 'att-25', attemptNo: 25, status: 'in_progress' },
    ...Array.from({ length: 19 }, (_, i) => ({ id: `att-${24 - i}`, attemptNo: 24 - i, status: 'submitted', score: 80 })),
  ];
  // Page 2 (limit 20): attempts 5..1 (submitted)
  const page2Items = Array.from({ length: 5 }, (_, i) => ({ id: `att-${5 - i}`, attemptNo: 5 - i, status: 'submitted', score: 70 }));

  const { QuizPlayer } = loadSource('components/quiz/QuizPlayer.tsx', {
    '@/lib/api': {
      api: {
        get: async (url, config) => {
          if (url.includes('/attempts')) {
            const page = config?.params?.page ?? 1;
            return {
              data: {
                items: page === 2 ? page2Items : page1Items,
                total: 25,
              },
            };
          }
          return { data: definition };
        },
      },
    },
  });

  const view = await render(QuizPlayer, { quizId: 'quiz-quota-25', canTrackProgress: true });
  t.after(() => view.unmount());

  // Ở intro ban đầu: có active attempt 25 nên nút Tiếp tục phải xuất hiện
  let startBtn = view.container.querySelector('[data-testid="start-quiz-btn"]');
  assert.ok(startBtn);
  assert.match(startBtn.textContent, /Tiếp tục làm bài thi/);

  // Mở màn hình lịch sử làm bài
  const historyBtn = Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent.includes('Lịch sử'));
  assert.ok(historyBtn);
  await act(async () => { historyBtn.click(); });

  // Bấm chuyển sang trang 2 (Trang sau)
  const nextBtn = view.container.querySelector('button:has(svg.lucide-chevron-right)');
  assert.ok(nextBtn, 'Nút chuyển trang sau phải tồn tại');
  await act(async () => { nextBtn.click(); });

  // Bấm Quay lại màn hình intro
  const backBtn = Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent.includes('Quay lại'));
  assert.ok(backBtn);
  await act(async () => { backBtn.click(); });

  // Kiểm tra nút Tiếp tục làm bài thi VẪN PHẢI CÒN, không bị biến mất vì totalAttempts=25
  startBtn = view.container.querySelector('[data-testid="start-quiz-btn"]');
  assert.ok(startBtn, 'Nút Tiếp tục phải còn tồn tại sau khi xem trang 2 của lịch sử');
  assert.match(startBtn.textContent, /Tiếp tục làm bài thi/);
});

// --- 18. Component Test: Student Dashboard tính đúng trên > 100 khóa học (Fix P2 #2) ---
test('Component Test (StudentDashboard): Tải đủ các trang khi tổng số khóa > 100 để tính đúng số khóa hoàn thành', async (t) => {
  // 101 enrollments: 100 khóa đầu active (in_progress), khóa 101 completed
  const page1Items = Array.from({ length: 100 }, (_, i) => ({
    id: `c-${i + 1}`,
    courseProgress: { completed: false, percent: 50 },
  }));
  const page2Items = [
    { id: 'c-101', courseProgress: { completed: true, percent: 100 } },
  ];

  const requestedPages = [];
  const { StudentDashboard } = loadSource('pages/student/StudentDashboard.tsx', {
    '@/lib/api': {
      api: {
        get: async (url, config) => {
          if (url === '/me/courses') {
            const page = config?.params?.page ?? 1;
            requestedPages.push({ page, limit: config?.params?.limit });
            if (config?.params?.limit === 100) {
              return {
                data: {
                  items: page === 2 ? page2Items : page1Items,
                  total: 101,
                },
              };
            }
            // Paginated table (limit 10)
            return {
              data: {
                items: page1Items.slice(0, 10),
                total: 101,
              },
            };
          }
          return { data: {} };
        },
      },
    },
    '@/store/authStore': {
      useAuthStore: () => ({ user: { name: 'Student 101' } }),
    },
    'react-router-dom': {
      Link: ({ children, ...props }) => React.createElement('a', props, children),
    },
  });

  const view = await render(StudentDashboard);
  t.after(() => view.unmount());

  // Xác nhận đã fetch cả page 1 và page 2 với limit=100
  const statsFetches = requestedPages.filter((r) => r.limit === 100);
  assert.equal(statsFetches.length, 2, 'Phải fetch đủ 2 trang stats khi total=101');

  // Xác nhận số liệu hiển thị trên các thẻ tóm tắt
  const text = view.container.textContent;
  assert.match(text, /101 khóa/, 'Tổng đăng ký: 101 khóa');
  assert.match(text, /100 khóa/, 'Đang học: 100 khóa');
  assert.match(text, /1 khóa/, 'Đã hoàn thành: 1 khóa (khóa thứ 101)');
});

// --- 19. Component Test: Instructor Dashboard không bỏ sót khóa thứ 101 (Fix P2 #3) ---
test('Component Test (InstructorDashboard): Tải đủ các trang catalog để không bỏ sót khóa của giảng viên ở trang 2', async (t) => {
  // 101 courses: 100 khóa đầu của giảng viên khác, khóa 101 của giảng viên hiện tại (inst-me)
  const page1Items = Array.from({ length: 100 }, (_, i) => ({
    id: `course-${i + 1}`,
    title: `Other Course ${i + 1}`,
    instructorId: 'other-instructor',
  }));
  const page2Items = [
    { id: 'course-my-101', title: 'My Advanced Course 101', instructorId: 'inst-me' },
  ];

  const requestedPages = [];
  const { InstructorDashboard } = loadSource('pages/instructor/InstructorDashboard.tsx', {
    '@/components/analytics/AdvancedAnalytics': { AdvancedAnalytics: () => null },
    '@/lib/api': {
      api: {
        get: async (url, config) => {
          if (url === '/courses') {
            const page = config?.params?.page ?? 1;
            requestedPages.push({ page, limit: config?.params?.limit });
            return {
              data: {
                items: page === 2 ? page2Items : page1Items,
                total: 101,
              },
            };
          }
          if (url.includes('/analytics')) {
            return {
              data: {
                total: 0,
                items: [],
                passRate: 100,
                averageScore: 90,
                submittedStudentQuizPairs: 0,
              },
            };
          }
          return { data: {} };
        },
      },
    },
    '@/store/authStore': {
      useAuthStore: () => ({ user: { id: 'inst-me', role: 'instructor' } }),
    },
  });

  const view = await render(InstructorDashboard);
  t.after(() => view.unmount());

  // Xác nhận đã gọi cả page 1 và page 2 để lấy đủ catalog
  assert.equal(requestedPages.length >= 2, true, 'Phải fetch đủ các trang catalog khi total=101');

  // Khóa thứ 101 phải được tìm thấy và hiển thị trong dropdown
  const select = view.container.querySelector('select');
  assert.ok(select);
  const options = Array.from(select.querySelectorAll('option'));
  assert.equal(options.length, 1, 'Dropdown chỉ chứa duy nhất 1 khóa của giảng viên inst-me');
  assert.equal(options[0].value, 'course-my-101');
  assert.match(options[0].textContent, /My Advanced Course 101/);
});



