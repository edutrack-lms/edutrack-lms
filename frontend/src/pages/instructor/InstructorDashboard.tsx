import { useState, useEffect } from 'react'
import { api } from '@/lib/api'
import type { CourseAnalytics } from '@/types/quiz'
import { useAuthStore } from '@/store/authStore'
import {
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Search
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AnalyticsOverview } from '@/components/analytics/AnalyticsOverview'
import { AdvancedAnalytics } from '@/components/analytics/AdvancedAnalytics'
import { formatAnalyticsMetric } from '@/lib/analytics'

interface CourseSimple {
  id: string
  title: string
  instructorId: string
}
interface CoursePage {
  items: CourseSimple[]
  total: number
}
const STUDENT_LIMIT = 20

export function InstructorDashboard() {
  const { user } = useAuthStore()
  const [courses, setCourses] = useState<CourseSimple[]>([])
  const [selectedCourseId, setSelectedCourseId] = useState('')
  const [analytics, setAnalytics] = useState<CourseAnalytics | null>(null)
  const [isLoadingCourses, setIsLoadingCourses] = useState(true)
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false)
  const [courseError, setCourseError] = useState(false)
  const [analyticsError, setAnalyticsError] = useState(false)
  const [courseAttempt, setCourseAttempt] = useState(0)
  const [analyticsAttempt, setAnalyticsAttempt] = useState(0)
  const [searchStudent, setSearchStudent] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    let isCurrent = true
    const controller = new AbortController()
    setIsLoadingCourses(true)
    setCourseError(false)
    setCourses([])
    setSelectedCourseId('')
    setAnalytics(null)
    setPage(1)
    setSearchStudent('')

    async function fetchAllCourses() {
      try {
        const readPage = async (coursePage: number) => {
          const response = await api.get<CoursePage | CourseSimple[]>(
            '/courses',
            {
              params: { page: coursePage, limit: 100 },
              signal: controller.signal
            }
          )
          return Array.isArray(response.data)
            ? { items: response.data, total: response.data.length }
            : response.data
        }
        const first = await readPage(1)
        if (!isCurrent) return
        const otherPages = await Promise.all(
          Array.from(
            { length: Math.max(0, Math.ceil(first.total / 100) - 1) },
            (_, index) => readPage(index + 2)
          )
        )
        if (!isCurrent) return
        const allCourses = [
          ...first.items,
          ...otherPages.flatMap((result) => result.items)
        ]
        const visibleCourses = allCourses.filter(
          (course) => user?.role === 'admin' || course.instructorId === user?.id
        )
        setCourses(visibleCourses)
        setSelectedCourseId(visibleCourses[0]?.id ?? '')
      } catch {
        if (isCurrent) setCourseError(true)
      } finally {
        if (isCurrent) setIsLoadingCourses(false)
      }
    }
    void fetchAllCourses()
    return () => {
      isCurrent = false
      controller.abort()
    }
  }, [user?.id, user?.role, courseAttempt])

  useEffect(() => {
    if (!selectedCourseId) return
    let isCurrent = true
    const controller = new AbortController()
    setIsLoadingAnalytics(true)
    setAnalyticsError(false)
    setAnalytics(null)
    api
      .get<CourseAnalytics>(`/courses/${selectedCourseId}/analytics`, {
        params: { page, limit: STUDENT_LIMIT },
        signal: controller.signal
      })
      .then((response) => {
        if (isCurrent) setAnalytics(response.data)
      })
      .catch(() => {
        if (isCurrent) setAnalyticsError(true)
      })
      .finally(() => {
        if (isCurrent) setIsLoadingAnalytics(false)
      })
    return () => {
      isCurrent = false
      controller.abort()
    }
  }, [selectedCourseId, page, analyticsAttempt])

  const totalPages = analytics
    ? Math.max(1, Math.ceil(analytics.total / analytics.limit))
    : 1
  const filteredStudents =
    analytics?.items.filter((student) =>
      student.name
        .toLocaleLowerCase('vi')
        .includes(searchStudent.trim().toLocaleLowerCase('vi'))
    ) ?? []
  const changePage = (nextPage: number) => {
    setAnalytics(null)
    setSearchStudent('')
    setPage(nextPage)
  }

  return (
    <div id="workspace-overview" className="instructor-dashboard mx-auto min-w-0 max-w-7xl py-4 space-y-6">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Thống kê khóa học
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Theo dõi tiến độ bài học và kết quả quiz của học viên.
          </p>
        </div>
        {!isLoadingCourses && !courseError && courses.length > 0 && (
          <div className="w-full lg:w-80 shrink-0">
            <label
              htmlFor="analytics-course"
              className="mb-1 block text-sm font-semibold text-slate-700"
            >
              Khóa học đã xuất bản
            </label>
            <select
              id="analytics-course"
              value={selectedCourseId}
              onChange={(event) => {
                if (event.target.value === selectedCourseId) return
                setAnalytics(null)
                setAnalyticsError(false)
                setSearchStudent('')
                setPage(1)
                setSelectedCourseId(event.target.value)
              }}
              className="h-11 w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:ring-2 focus:ring-blue-500"
            >
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>
          </div>
        )}
      </header>

      {isLoadingCourses ? (
        <LoadingState text="Đang tải danh sách khóa học..." />
      ) : courseError ? (
        <ErrorState
          text="Không thể tải danh sách khóa học. Vui lòng thử lại."
          retry={() => setCourseAttempt((value) => value + 1)}
        />
      ) : courses.length === 0 ? (
        <div
          role="status"
          className="rounded-xl border bg-white p-8 text-center text-slate-600"
        >
          Chưa có khóa học đã xuất bản để xem thống kê.
        </div>
      ) : isLoadingAnalytics ? (
        <LoadingState text="Đang tổng hợp số liệu thống kê..." />
      ) : analyticsError ? (
        <ErrorState
          text="Không thể tải thống kê khóa học. Vui lòng thử lại hoặc chọn khóa học khác."
          retry={() => setAnalyticsAttempt((value) => value + 1)}
        />
      ) : analytics ? (
        <>
          {analytics.totalStudents === 0 && (
            <p
              role="status"
              data-testid="analytics-course-empty"
              className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900"
            >
              Khóa học chưa có dữ liệu học tập. Chưa có học viên ghi danh.
            </p>
          )}
          <AnalyticsOverview analytics={analytics} />
          <section
            aria-labelledby="student-list-title"
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b bg-slate-50 p-4 sm:p-5">
              <div>
                <h2
                  id="student-list-title"
                  className="text-lg font-bold text-slate-900"
                >
                  Danh sách học viên ({analytics.total})
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Trang {analytics.page} / {totalPages} · Tối đa{' '}
                  {analytics.limit} học viên mỗi trang
                </p>
              </div>
              <div className="w-full sm:w-64">
                <label
                  htmlFor="analytics-student-search"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Lọc tên trong trang hiện tại
                </label>
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="absolute left-3 top-2.5 h-4 w-4 text-slate-500"
                  />
                  <Input
                    id="analytics-student-search"
                    type="search"
                    placeholder="Tên học viên..."
                    className="h-9 bg-white pl-9 text-sm"
                    value={searchStudent}
                    onChange={(event) => setSearchStudent(event.target.value)}
                  />
                </div>
              </div>
            </div>
            <div
              className="overflow-x-auto"
              role="region"
              aria-label="Bảng tiến độ học viên"
              tabIndex={0}
            >
              <table className="w-full min-w-[680px] text-left text-sm">
                <caption className="sr-only">
                  Tiến độ và kết quả quiz của học viên trong trang hiện tại
                </caption>
                <thead className="border-b bg-slate-50 text-xs text-slate-600">
                  <tr>
                    {[
                      'Tên học viên',
                      'Tiến độ bài học',
                      'Cặp học viên/quiz đã nộp',
                      'Điểm trung bình / 100',
                      'Tỷ lệ đạt quiz'
                    ].map((label) => (
                      <th key={label} scope="col" className="px-5 py-3">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        role="status"
                        className="p-8 text-center text-slate-600"
                      >
                        {searchStudent.trim()
                          ? 'Không có học viên khớp tên trong trang hiện tại.'
                          : analytics.total === 0
                            ? 'Chưa có học viên ghi danh.'
                            : 'Trang hiện tại không có học viên. Hãy chuyển về trang trước.'}
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((student) => {
                      const progress = student.courseProgress
                      return (
                        <tr key={student.studentId}>
                          <th
                            scope="row"
                            className="px-5 py-4 font-semibold text-slate-900"
                          >
                            {student.name}
                          </th>
                          <td className="min-w-48 px-5 py-4">
                            {progress ? (
                              <>
                                <div className="mb-1 flex justify-between gap-4 text-xs">
                                  <span>{progress.percent}%</span>
                                  <span className="text-slate-600">
                                    {progress.completedLessons} /{' '}
                                    {progress.requiredLessons} bài
                                  </span>
                                </div>
                                <div
                                  className="h-2 overflow-hidden rounded-full bg-slate-100"
                                  aria-hidden="true"
                                >
                                  <div
                                    className={
                                      progress.completed
                                        ? 'h-full bg-green-600'
                                        : 'h-full bg-blue-600'
                                    }
                                    style={{
                                      width: `${Math.min(100, Math.max(0, progress.percent))}%`
                                    }}
                                  />
                                </div>
                              </>
                            ) : (
                              'Chưa có dữ liệu'
                            )}
                          </td>
                          <td className="px-5 py-4">
                            {student.submittedStudentQuizPairs}
                          </td>
                          <td className="px-5 py-4">
                            {formatAnalyticsMetric(student.averageScore)}
                          </td>
                          <td className="px-5 py-4">
                            {formatAnalyticsMetric(student.passRate, '%')}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t bg-slate-50 p-4">
              <p role="status" className="text-xs text-slate-600">
                Hiển thị {filteredStudents.length} / {analytics.items.length}{' '}
                học viên trong trang · Tổng {analytics.total} học viên
              </p>
              <nav
                aria-label="Phân trang học viên"
                className="flex items-center gap-2"
              >
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Trang trước"
                  className="h-9 w-9"
                  disabled={page <= 1}
                  onClick={() => changePage(Math.max(1, page - 1))}
                >
                  <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                </Button>
                <span className="px-2 text-xs font-semibold">
                  Trang {analytics.page} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Trang sau"
                  className="h-9 w-9"
                  disabled={page >= totalPages}
                  onClick={() => changePage(Math.min(totalPages, page + 1))}
                >
                  <ChevronRight aria-hidden="true" className="h-4 w-4" />
                </Button>
              </nav>
            </div>
          </section>
        </>
      ) : null}
      {!isLoadingCourses && !courseError && selectedCourseId && (user?.role === 'instructor' || user?.role === 'admin') && (
        <AdvancedAnalytics key={`${user.id}-${selectedCourseId}`} courseId={selectedCourseId} />
      )}
    </div>
  )
}

function LoadingState({ text }: { text: string }) {
  return (
    <div
      role="status"
      data-testid="analytics-loading"
      aria-busy="true"
      className="rounded-xl border bg-white p-4 sm:p-6 text-slate-600"
    >
      <p className="mb-5 text-sm font-medium">{text}</p>
      <div aria-hidden="true" className="space-y-6 motion-safe:animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="h-4 w-2/3 rounded bg-slate-200" />
              <div className="h-8 w-1/2 rounded bg-slate-200" />
              <div className="h-3 w-full rounded bg-slate-100" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[0, 1].map(index => (
            <div key={index} className="h-40 rounded-xl bg-slate-100" />
          ))}
        </div>
      </div>
    </div>
  )
}
function ErrorState({ text, retry }: { text: string; retry: () => void }) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-red-200 bg-red-50 p-8 text-center"
    >
      <AlertCircle
        aria-hidden="true"
        className="mx-auto mb-3 h-8 w-8 text-red-600"
      />
      <p className="mb-4 text-red-800">{text}</p>
      <Button variant="outline" onClick={retry}>
        Thử lại
      </Button>
    </div>
  )
}
