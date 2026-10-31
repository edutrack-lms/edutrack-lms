import { Component, lazy, Suspense, useMemo } from 'react'
import type { ReactNode } from 'react'
import { Users, Award, TrendingUp, GraduationCap, CircleCheck, Clock } from 'lucide-react'
import type { CourseAnalytics } from '@/types/quiz'
import { formatAnalyticsMetric, progressDistribution } from '@/lib/analytics'

const ProgressChart = lazy(() => import('@/components/analytics/ProgressChart'))

export function AnalyticsOverview({
  analytics
}: {
  analytics: CourseAnalytics
}) {
  const buckets = useMemo(
    () =>
      progressDistribution(analytics.items).filter(
        (bucket, index) => index < 5 || bucket.count > 0
      ),
    [analytics.items]
  )
  const metrics = [
    {
      id: 'total-students',
      label: 'Tổng học viên',
      value: analytics.totalStudents,
      note: 'Ghi danh đang học hoặc đã hoàn thành',
      icon: Users
    },
    {
      id: 'submitted-pairs',
      label: 'Cặp học viên/quiz đã nộp',
      value: analytics.submittedStudentQuizPairs,
      note: 'Mỗi học viên/quiz được tính một lần',
      icon: Award
    },
    {
      id: 'average-score',
      label: 'Điểm trung bình',
      value: formatAnalyticsMetric(analytics.averageScore, ' / 100'),
      note: 'Điểm cao nhất của mỗi cặp đã nộp',
      icon: TrendingUp
    },
    {
      id: 'pass-rate',
      label: 'Tỷ lệ đạt quiz',
      value: formatAnalyticsMetric(analytics.passRate, '%'),
      note: 'Trên các cặp đã nộp; ngưỡng 60% trước làm tròn',
      icon: GraduationCap
    },
    {
      id: 'completion-rate',
      label: 'Tỷ lệ hoàn thành toàn khóa',
      value: formatAnalyticsMetric(analytics.completionRate, '%'),
      note: 'Học viên hoàn thành mọi bài bắt buộc hiện tại',
      icon: CircleCheck
    },
    {
      id: 'total-watch-time',
      label: 'Thời gian xem đã ghi nhận',
      value: formatAnalyticsMetric(analytics.totalWatchTime, ' giây'),
      note: 'Chỉ các phiên đã được theo dõi; chưa bao gồm lịch sử chưa ghi nhận',
      icon: Clock
    }
  ]
  return (
    <div className="space-y-6">
      <section aria-labelledby="course-metrics-title">
        <h2
          id="course-metrics-title"
          className="text-xl font-bold text-slate-900"
        >
          Tổng quan toàn khóa học
        </h2>
        <p className="mt-1 mb-4 text-sm text-slate-600">
          Số liệu tổng hợp toàn khóa học, độc lập với trang học viên và bộ lọc
          tên bên dưới.
        </p>
        <div
          data-testid="instructor-analytics-metrics"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {metrics.map(({ id, label, value, note, icon: Icon }) => (
            <div
              key={id}
              data-testid={`analytics-${id}`}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3 text-sm text-slate-600">
                <h3>{label}</h3>
                <Icon
                  aria-hidden="true"
                  className="h-5 w-5 shrink-0 text-blue-600"
                />
              </div>
              <p className="my-3 text-2xl font-bold text-slate-900">{value}</p>
              <p className="text-xs text-slate-600">{note}</p>
            </div>
          ))}
        </div>
      </section>
      <section
        data-testid="analytics-page-progress"
        aria-labelledby="progress-chart-title"
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs"
      >
        <h2
          id="progress-chart-title"
          className="text-xl font-bold text-slate-900"
        >
          Phân bố tiến độ bài học — trang hiện tại
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Trang {analytics.page}: {analytics.items.length} / {analytics.total}{' '}
          học viên. Không đại diện cho toàn khóa học; không thay đổi khi lọc
          tên.
        </p>
        {analytics.items.length === 0 ? (
          <p role="status" className="py-8 text-center text-slate-600">
            Chưa có dữ liệu tiến độ ở trang này.
          </p>
        ) : (
          <>
            <ChartBoundary key={analytics.courseId}>
              <Suspense
                fallback={
                  <p role="status" className="py-8 text-slate-600">
                    Đang tải biểu đồ; số liệu có trong bảng bên dưới.
                  </p>
                }
              >
                <ProgressChart buckets={buckets} />
              </Suspense>
            </ChartBoundary>
            <table className="mt-3 w-full text-sm">
              <caption className="text-left font-semibold text-slate-700 mb-2">
                Số học viên theo tiến độ (trang hiện tại)
              </caption>
              <thead>
                <tr className="border-b text-slate-600">
                  <th scope="col" className="py-2 text-left">
                    Tiến độ bài học bắt buộc
                  </th>
                  <th scope="col" className="py-2 text-right">
                    Số học viên
                  </th>
                </tr>
              </thead>
              <tbody>
                {buckets.map((bucket) => (
                  <tr key={bucket.label} className="border-b border-slate-100">
                    <th scope="row" className="py-2 text-left font-normal">
                      {bucket.label}
                    </th>
                    <td className="py-2 text-right font-semibold">
                      {bucket.count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>
      <section aria-labelledby="pending-series-title">
        <h2
          id="pending-series-title"
          className="text-lg font-bold text-slate-900"
        >
          Biểu đồ chờ dữ liệu chuỗi
        </h2>
        <div className="mt-3 grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[
            [
              'score-distribution',
              'Phổ điểm quiz',
              'Kết quả quiz toàn khóa phân bố như thế nào?',
              'Chờ cấu hình dữ liệu chuỗi phổ điểm.'
            ],
            [
              'module-progress',
              'Tiến độ theo module',
              'Module nào cần hỗ trợ thêm?',
              'Chờ cấu hình dữ liệu chuỗi tiến độ theo module.'
            ]
          ].map(([id, title, question, note]) => (
            <div
              key={id}
              data-testid={`analytics-${id}-pending`}
              className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4"
            >
              <h3 className="font-semibold text-slate-800">{title}</h3>
              <p className="mt-2 text-sm text-slate-600">{question}</p>
              <div aria-hidden="true" className="my-4 h-24 rounded border-b border-l border-slate-300 bg-white" />
              <p className="my-2 text-slate-600">Chưa có dữ liệu</p>
              <p className="text-xs text-slate-600">{note}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

class ChartBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <p role="status" className="py-6 text-sm text-slate-600">
        Không thể hiển thị biểu đồ. Vui lòng xem bảng số liệu bên dưới.
      </p>
    ) : (
      this.props.children
    )
  }
}
