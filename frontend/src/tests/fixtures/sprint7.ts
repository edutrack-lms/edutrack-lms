import type { AdvancedOverview, AnalyticsPage, QuizAnalytics, RiskStudentsResponse, VideoAnalytics } from '@/types/advancedAnalytics'

// Synthetic UI fixtures authored from sprint7-contract.md (2026-11-08).
// NOT official ground truth, database seed, or evidence of a live API response.
export const fixtureSource = 'SYNTHETIC UI MOCK — Sprint 7 contract 2026-11-08; not live API evidence'
const meta = { courseId: '10000000-0000-4000-8000-000000000001', generatedAt: '2026-11-08T13:30:00.000Z' }
const id = (n: number) => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`
export const overviewFixture: AdvancedOverview = {
  ...meta, eligibleStudents: 3,
  modules: [
    { moduleId: id(1), title: 'Nhập môn', orderIndex: 1, requiredLessons: 2, completedStudents: 1, eligibleStudents: 3, completionRate: 33.33 },
    { moduleId: id(2), title: 'Thực hành', orderIndex: 2, requiredLessons: 1, completedStudents: 0, eligibleStudents: 3, completionRate: 0 },
    { moduleId: id(3), title: 'Tài liệu tham khảo', orderIndex: 3, requiredLessons: 0, completedStudents: 0, eligibleStudents: 3, completionRate: null },
  ],
  scoreHistogram: { basis: 'BEST_STORED_STUDENT_QUIZ_PAIR', sampleCount: 3, bins: [
    { key: '0_20', lower: 0, upper: 20, upperInclusive: false, count: 0 },
    { key: '20_40', lower: 20, upper: 40, upperInclusive: false, count: 0 },
    { key: '40_60', lower: 40, upper: 60, upperInclusive: false, count: 1 },
    { key: '60_80', lower: 60, upper: 80, upperInclusive: false, count: 1 },
    { key: '80_100', lower: 80, upper: 100, upperInclusive: true, count: 1 },
  ] },
}
export const videosFixture: AnalyticsPage<VideoAnalytics> = {
  ...meta, page: 1, limit: 20, total: 2, items: [
    { videoId: id(4), lessonId: id(5), title: 'Giới thiệu khóa học', duration: 100, totalWatchTime: 55,
      positionSampleSessions: 3, excludedPositionSessions: 1, completionSessions: 1, videoCompletionRate: 33.33,
      positionBins: Array.from({ length: 10 }, (_, i) => ({ key: `${i * 10}_${(i + 1) * 10}`, lowerPercent: i * 10, upperPercent: (i + 1) * 10, upperInclusive: i === 9, count: i === 2 ? 2 : i === 9 ? 1 : 0 })),
      dropOffProxy: { method: 'MAX_POSITION_SESSION_PROXY', binKey: '20_30', count: 2, shareOfSample: 66.67 },
    },
    { videoId: id(6), lessonId: id(7), title: 'Video chưa có counter', duration: 120, totalWatchTime: null,
      positionSampleSessions: 0, excludedPositionSessions: 1, completionSessions: 0, videoCompletionRate: null,
      positionBins: Array.from({ length: 10 }, (_, i) => ({ key: `${i * 10}_${(i + 1) * 10}`, lowerPercent: i * 10, upperPercent: (i + 1) * 10, upperInclusive: i === 9, count: 0 })), dropOffProxy: null,
    },
  ],
}
export const quizzesFixture: AnalyticsPage<QuizAnalytics> = {
  ...meta, page: 1, limit: 20, total: 2, items: [
    { quizId: id(8), lessonId: id(9), title: 'Kiến thức nền tảng', eligibleStudents: 3, attemptedStudents: 3, submittedStudents: 3, submittedAttempts: 5,
      averageScore: 66.67, passRate: 66.67, attemptRate: 100, hardestQuestion: { questionId: id(10), orderIndex: 1, correctAttempts: 2, submittedAttempts: 5, successRate: 40 } },
    { quizId: id(11), lessonId: id(12), title: 'Quiz chưa nộp', eligibleStudents: 3, attemptedStudents: 0, submittedStudents: 0, submittedAttempts: 0,
      averageScore: null, passRate: null, attemptRate: 0, hardestQuestion: null },
  ],
}
export const riskFixture: RiskStudentsResponse = {
  ...meta, page: 1, limit: 20, total: 3,
  summary: { activeStudents: 3, highRisk: 1, moderateRisk: 1, onTrack: 1 },
  items: [
    { studentId: id(13), name: 'Học viên mẫu A', enrolledAt: '2026-10-01T00:00:00.000Z', riskLevel: 'HIGH_RISK', reasons: ['NO_VIDEO_PROGRESS_OVER_7_DAYS', 'AVERAGE_QUIZ_SCORE_BELOW_50'],
      metrics: { lastActivityAt: '2026-10-31T13:30:00.000Z', daysInactive: 8, averageQuizScore: 40, submittedQuizCount: 1, courseProgress: { requiredLessons: 2, completedLessons: 0, percent: 0, completed: false } } },
    // Rounded 49.995 is 50 at output, but the server still flags low score.
    { studentId: id(14), name: 'Học viên điểm làm tròn', enrolledAt: '2026-10-01T00:00:00.000Z', riskLevel: 'MODERATE_RISK', reasons: ['AVERAGE_QUIZ_SCORE_BELOW_50'],
      metrics: { lastActivityAt: '2026-11-06T13:30:00.000Z', daysInactive: 2, averageQuizScore: 50, submittedQuizCount: 2, courseProgress: { requiredLessons: 2, completedLessons: 1, percent: 50, completed: false } } },
    { studentId: id(15), name: 'Học viên chưa nộp quiz', enrolledAt: '2026-11-07T13:30:00.000Z', riskLevel: 'ON_TRACK', reasons: ['NEW_ENROLLMENT_GRACE_PERIOD', 'NO_QUIZ_SUBMISSION'],
      metrics: { lastActivityAt: '2026-11-07T13:30:00.000Z', daysInactive: 1, averageQuizScore: null, submittedQuizCount: 0, courseProgress: { requiredLessons: 2, completedLessons: 0, percent: 0, completed: false } } },
  ],
}
