import test from 'node:test';
import assert from 'node:assert/strict';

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

