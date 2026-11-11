import { api } from '@/lib/api'
import type { AdvancedOverview, AnalyticsPage, QuizAnalytics, RiskFilter, RiskStudentsResponse, VideoAnalytics } from '@/types/advancedAnalytics'

// Use the authenticated API client. No automatic fallback to synthetic data.
export const advancedAnalyticsClient = {
  async overview(courseId: string, signal: AbortSignal) {
    return (await api.get<AdvancedOverview>(`/courses/${courseId}/analytics/overview`, { signal })).data
  },
  async videos(courseId: string, page: number, signal: AbortSignal) {
    return (await api.get<AnalyticsPage<VideoAnalytics>>(`/courses/${courseId}/analytics/videos`, { params: { page, limit: 20 }, signal })).data
  },
  async quizzes(courseId: string, page: number, signal: AbortSignal) {
    return (await api.get<AnalyticsPage<QuizAnalytics>>(`/courses/${courseId}/analytics/quizzes`, { params: { page, limit: 20 }, signal })).data
  },
  async riskStudents(courseId: string, page: number, riskLevel: RiskFilter, signal: AbortSignal) {
    return (await api.get<RiskStudentsResponse>(`/courses/${courseId}/risk-students`, { params: { page, limit: 20, riskLevel }, signal })).data
  },
}

export function advancedErrorMessage(error: unknown): string {
  const response = (error as { response?: { status?: number; data?: { code?: string } } })?.response
  if (response?.status === 503 && response.data?.code === 'ADVANCED_ANALYTICS_DISABLED') return 'Chức năng Analytics nâng cao đang được tắt. Thống kê cơ bản vẫn hoạt động.'
  if (response?.status === 503) return 'Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.'
  if (response?.status === 403) return 'Bạn không có quyền xem dữ liệu khóa học này.'
  if (response?.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
  if (response?.status === 404) return 'Không tìm thấy dữ liệu hoặc API nâng cao chưa được triển khai.'
  return 'Không thể tải dữ liệu. Vui lòng kiểm tra kết nối và thử lại.'
}

export const riskLabels = { ALL: 'Tất cả', HIGH_RISK: 'Cảnh báo cao', MODERATE_RISK: 'Cảnh báo vừa', ON_TRACK: 'Chưa có cảnh báo' } as const
export const reasonLabels = {
  NEW_ENROLLMENT_GRACE_PERIOD: 'Mới ghi danh trong 7 ngày — đang trong thời gian ân hạn',
  NO_QUIZ_SUBMISSION: 'Chưa có bài nộp quiz',
  NO_VIDEO_PROGRESS_OVER_7_DAYS: 'Không cập nhật tiến độ video quá 7 ngày',
  AVERAGE_QUIZ_SCORE_BELOW_50: 'Điểm quiz trung bình dưới 50 trước làm tròn',
} as const

export const binLabel = (lower: number, upper: number, inclusive: boolean) => `[${lower}, ${upper}${inclusive ? ']' : ')'}`
