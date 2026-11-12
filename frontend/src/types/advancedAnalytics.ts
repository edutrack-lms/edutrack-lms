import type { CourseProgressSummary } from '@/types/quiz'

export interface AnalyticsResponse { courseId: string; generatedAt: string }
export interface AnalyticsPage<T> extends AnalyticsResponse {
  items: T[]; page: number; limit: number; total: number
}
export interface ModuleCompletion {
  moduleId: string; title: string; orderIndex: number; requiredLessons: number
  completedStudents: number; eligibleStudents: number; completionRate: number | null
}
export interface ScoreBin {
  key: '0_20' | '20_40' | '40_60' | '60_80' | '80_100'
  lower: number; upper: number; upperInclusive: boolean; count: number
}
export interface AdvancedOverview extends AnalyticsResponse {
  eligibleStudents: number; modules: ModuleCompletion[]
  scoreHistogram: { basis: 'BEST_STORED_STUDENT_QUIZ_PAIR'; sampleCount: number; bins: ScoreBin[] }
}
export interface PositionBin {
  key: string; lowerPercent: number; upperPercent: number; upperInclusive: boolean; count: number
}
export interface VideoAnalytics {
  videoId: string; lessonId: string; title: string; duration: number
  totalWatchTime: number | null; positionSampleSessions: number; excludedPositionSessions: number
  completionSessions: number; videoCompletionRate: number | null; positionBins: PositionBin[]
  dropOffProxy: { method: 'MAX_POSITION_SESSION_PROXY'; binKey: string; count: number; shareOfSample: number } | null
}
export interface QuizAnalytics {
  quizId: string; lessonId: string; title: string; eligibleStudents: number
  attemptedStudents: number; submittedStudents: number; submittedAttempts: number
  averageScore: number | null; passRate: number | null; attemptRate: number | null
  hardestQuestion: { questionId: string; orderIndex: number; correctAttempts: number; submittedAttempts: number; successRate: number } | null
}
export type RiskLevel = 'HIGH_RISK' | 'MODERATE_RISK' | 'ON_TRACK'
export type RiskFilter = 'ALL' | RiskLevel
export type RiskReason = 'NEW_ENROLLMENT_GRACE_PERIOD' | 'NO_QUIZ_SUBMISSION' | 'NO_VIDEO_PROGRESS_OVER_7_DAYS' | 'AVERAGE_QUIZ_SCORE_BELOW_50'
export interface RiskStudent {
  studentId: string; name: string; enrolledAt: string; riskLevel: RiskLevel; reasons: RiskReason[]
  metrics: { lastActivityAt: string; daysInactive: number; averageQuizScore: number | null; submittedQuizCount: number; courseProgress: CourseProgressSummary }
}
export interface RiskStudentsResponse extends AnalyticsPage<RiskStudent> {
  summary: { activeStudents: number; highRisk: number; moderateRisk: number; onTrack: number }
}
