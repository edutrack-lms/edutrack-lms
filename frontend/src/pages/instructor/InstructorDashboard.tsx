import { useState, useEffect } from "react"
import { api } from "@/lib/api"
import type { CourseAnalytics, StudentAnalytics } from "@/types/quiz"
import { useAuthStore } from "@/store/authStore"
import { 
  Users, 
  Award, 
  TrendingUp, 
  GraduationCap, 
  ChevronLeft, 
  ChevronRight, 
  Loader2, 
  AlertCircle, 
  Search, 
  BarChart2 
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

interface CourseSimple {
  id: string
  title: string
}

export function InstructorDashboard() {
  const { user } = useAuthStore()
  const [courses, setCourses] = useState<CourseSimple[]>([])
  const [selectedCourseId, setSelectedCourseId] = useState<string>("")
  const [analytics, setAnalytics] = useState<CourseAnalytics | null>(null)
  
  const [isLoadingCourses, setIsLoadingCourses] = useState(true)
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [searchStudent, setSearchStudent] = useState("")
  
  const [page, setPage] = useState(1)
  const limit = 20

  // 1. Lấy danh sách khóa học để Giảng viên chọn xem (xử lý toàn bộ các trang nếu > 100)
  useEffect(() => {
    let isCurrent = true
    setIsLoadingCourses(true)

    const fetchAllCourses = async () => {
      try {
        const firstRes = await api.get('/courses', { params: { page: 1, limit: 100 } })
        if (!isCurrent) return
        let allItems: any[] = firstRes.data?.items || (Array.isArray(firstRes.data) ? firstRes.data : [])
        const totalCount = firstRes.data?.total ?? allItems.length
        const totalPages = Math.ceil(totalCount / 100)

        if (totalPages > 1) {
          const promises = []
          for (let p = 2; p <= totalPages; p++) {
            promises.push(api.get('/courses', { params: { page: p, limit: 100 } }))
          }
          const results = await Promise.all(promises)
          if (!isCurrent) return
          for (const r of results) {
            const pageItems = r.data?.items || (Array.isArray(r.data) ? r.data : [])
            allItems = allItems.concat(pageItems)
          }
        }

        // Lọc khóa học của giảng viên (nếu là admin thì xem được tất cả)
        const myCourses = allItems.filter((c: any) => 
          !user?.id || user?.role === 'admin' || c.instructorId === user.id
        )
        setCourses(myCourses)
        if (myCourses.length > 0) {
          setSelectedCourseId(myCourses[0].id)
        }
      } catch (err) {
        console.error("Lỗi lấy danh sách khóa học:", err)
      } finally {
        if (isCurrent) setIsLoadingCourses(false)
      }
    }

    fetchAllCourses()

    return () => {
      isCurrent = false
    }
  }, [user?.id, user?.role])

  // 2. Lấy dữ liệu Analytics của khóa học được chọn
  useEffect(() => {
    if (!selectedCourseId) return

    let isCurrent = true
    setIsLoadingAnalytics(true)
    setErrorMessage(null)

    api.get(`/courses/${selectedCourseId}/analytics`, { params: { page, limit } })
      .then((res) => {
        if (!isCurrent) return
        setAnalytics(res.data)
      })
      .catch((err) => {
        if (!isCurrent) return
        console.error("Lỗi tải Analytics:", err)
        setErrorMessage(err.response?.data?.message || "Không thể tải số liệu thống kê khóa học.")
        setAnalytics(null)
      })
      .finally(() => {
        if (isCurrent) setIsLoadingAnalytics(false)
      })

    return () => {
      isCurrent = false
    }
  }, [selectedCourseId, page])

  const totalPages = analytics ? Math.max(1, Math.ceil(analytics.total / limit)) : 1

  // Lọc học viên theo từ khóa tìm kiếm phía client
  const filteredStudents = analytics?.items?.filter((s) => 
    s.name.toLowerCase().includes(searchStudent.toLowerCase())
  ) || []

  // Tính phân bố tiến độ theo các mốc: 0%, 1-25%, 26-50%, 51-75%, 76-99%, 100% bằng CSS
  const progressBuckets = {
    p0: 0,
    p25: 0,
    p50: 0,
    p75: 0,
    p100: 0
  }

  if (analytics?.items) {
    analytics.items.forEach((item) => {
      const p = item.courseProgress?.percent ?? 0
      if (p === 0) progressBuckets.p0++
      else if (p <= 25) progressBuckets.p25++
      else if (p <= 50) progressBuckets.p50++
      else if (p <= 75) progressBuckets.p75++
      else progressBuckets.p100++
    })
  }

  const maxBucketCount = Math.max(1, ...Object.values(progressBuckets))

  return (
    <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 max-w-7xl">
      
      {/* 1. Header & Bộ chọn Khóa học */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">
            THỐNG KÊ TIẾN ĐỘ & KẾT QUẢ KHÓA HỌC
          </h1>
          <p className="text-gray-600 mt-1">
            Theo dõi tiến trình học viên, tỷ lệ đạt bài kiểm tra và điểm số trung bình (FR-18, UI-08).
          </p>
        </div>

        {/* Dropdown chọn khóa học */}
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-gray-700 whitespace-nowrap">Chọn khóa học:</span>
          {isLoadingCourses ? (
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          ) : (
            <select 
              value={selectedCourseId}
              onChange={(e) => {
                setSelectedCourseId(e.target.value)
                setPage(1)
              }}
              className="h-10 px-3 py-2 text-sm font-medium border border-slate-300 rounded-md bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {isLoadingAnalytics ? (
        <div className="py-32 text-center bg-white rounded-xl border border-slate-200">
          <Loader2 className="h-10 w-10 animate-spin text-blue-600 mx-auto mb-3" />
          <p className="text-gray-500 font-medium">Đang tổng hợp số liệu thống kê...</p>
        </div>
      ) : errorMessage ? (
        <div className="p-8 text-center bg-red-50 rounded-xl border border-red-200">
          <AlertCircle className="h-10 w-10 text-red-500 mx-auto mb-2" />
          <p className="text-red-700 font-medium">{errorMessage}</p>
        </div>
      ) : analytics ? (
        <>
          {/* 2. Headline Metrics (Chỉ số tổng hợp) */}
          <div data-testid="instructor-analytics-metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-gray-500 uppercase font-semibold">Tổng học viên</span>
                <Users className="h-5 w-5 text-blue-600" />
              </div>
              <div className="text-3xl font-extrabold text-gray-900">{analytics.totalStudents}</div>
              <span className="text-xs text-gray-400 mt-1 block">Đã ghi danh khóa học</span>
            </div>

            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-gray-500 uppercase font-semibold">Lượt nộp Quiz</span>
                <Award className="h-5 w-5 text-purple-600" />
              </div>
              <div className="text-3xl font-extrabold text-purple-900">{analytics.submittedStudentQuizPairs}</div>
              <span className="text-xs text-gray-400 mt-1 block">Cặp học viên/quiz đã nộp</span>
            </div>

            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-gray-500 uppercase font-semibold">Điểm trung bình</span>
                <TrendingUp className="h-5 w-5 text-amber-600" />
              </div>
              <div className="text-3xl font-extrabold text-amber-900">
                {analytics.averageScore !== null ? `${analytics.averageScore} / 100` : "-"}
              </div>
              <span className="text-xs text-gray-400 mt-1 block">Điểm cao nhất mỗi học viên</span>
            </div>

            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-gray-500 uppercase font-semibold">Tỷ lệ đạt bài thi</span>
                <GraduationCap className="h-5 w-5 text-green-600" />
              </div>
              <div className="text-3xl font-extrabold text-green-700">
                {analytics.passRate !== null ? `${analytics.passRate}%` : "-"}
              </div>
              <span className="text-xs text-gray-400 mt-1 block">Ngưỡng thực tế ≥ 60 điểm</span>
            </div>
          </div>

          {/* 3. Biểu đồ phân bổ tiến độ bằng CSS thuần (Không cài thư viện chart) */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs mb-8">
            <div className="flex items-center gap-2 mb-6">
              <BarChart2 className="h-5 w-5 text-blue-600" />
              <h2 className="text-base font-bold text-gray-900 uppercase tracking-tight">
                Phân bố mức độ hoàn thành bài học (Trang hiện tại: {analytics?.items?.length || 0} / {analytics?.total || 0} học viên)
              </h2>
            </div>

            <div className="grid grid-cols-5 gap-4 pt-4">
              {[
                { label: "0% (Chưa học)", count: progressBuckets.p0, color: "bg-slate-300" },
                { label: "1% - 25%", count: progressBuckets.p25, color: "bg-blue-300" },
                { label: "26% - 50%", count: progressBuckets.p50, color: "bg-blue-400" },
                { label: "51% - 75%", count: progressBuckets.p75, color: "bg-blue-500" },
                { label: "76% - 100%", count: progressBuckets.p100, color: "bg-green-500" },
              ].map((bucket, idx) => {
                const heightPercent = Math.max(8, (bucket.count / maxBucketCount) * 100)

                return (
                  <div key={idx} className="flex flex-col items-center">
                    <div className="w-full h-32 flex items-end justify-center bg-slate-50 rounded-t-lg p-2 border-b border-slate-200">
                      <div 
                        className={`w-12 rounded-t-md transition-all duration-500 flex items-center justify-center text-xs font-bold text-white ${bucket.color}`}
                        style={{ height: `${heightPercent}%` }}
                      >
                        {bucket.count > 0 ? bucket.count : ""}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-gray-700 mt-2 text-center">{bucket.label}</span>
                    <span className="text-xs text-gray-400 font-medium">({bucket.count} học viên)</span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* 4. Bảng danh sách học viên & tiến độ chi tiết */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <h2 className="font-bold text-gray-900 text-lg uppercase tracking-tight">
                Danh sách học viên ({analytics.total})
              </h2>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                <Input 
                  placeholder="Tìm theo tên học viên..."
                  className="pl-9 h-9 text-xs border-slate-300 bg-white"
                  value={searchStudent}
                  onChange={(e) => setSearchStudent(e.target.value)}
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b bg-slate-100/70 text-xs text-gray-600 uppercase font-semibold">
                    <th className="py-3.5 px-6">Tên học viên</th>
                    <th className="py-3.5 px-6 w-1/3">Tiến độ khóa học</th>
                    <th className="py-3.5 px-6">Quiz đã nộp</th>
                    <th className="py-3.5 px-6">Điểm trung bình</th>
                    <th className="py-3.5 px-6">Tỷ lệ đạt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-gray-500 italic">
                        Không tìm thấy học viên nào.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((st: StudentAnalytics) => {
                      const percent = st.courseProgress?.percent ?? 0
                      const isCompleted = st.courseProgress?.completed === true

                      return (
                        <tr key={st.studentId} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-4 px-6 font-bold text-gray-900">
                            {st.name}
                          </td>

                          {/* Thanh tiến độ */}
                          <td className="py-4 px-6">
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-gray-800">{percent}%</span>
                                <span className="text-gray-500">
                                  {st.courseProgress?.completedLessons} / {st.courseProgress?.requiredLessons} bài
                                </span>
                              </div>
                              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden border border-slate-200">
                                <div 
                                  className={`h-full transition-all duration-300 ${isCompleted ? 'bg-green-500' : 'bg-blue-600'}`}
                                  style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          {/* Quiz đã nộp */}
                          <td className="py-4 px-6 font-medium text-gray-700">
                            {st.submittedStudentQuizPairs} bài
                          </td>

                          {/* Điểm TB */}
                          <td className="py-4 px-6 font-bold text-gray-900">
                            {st.averageScore !== null ? `${st.averageScore} / 100` : "-"}
                          </td>

                          {/* Tỷ lệ đạt */}
                          <td className="py-4 px-6">
                            {st.passRate !== null ? (
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                st.passRate >= 60 ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                              }`}>
                                {st.passRate}%
                              </span>
                            ) : (
                              <span className="text-gray-400 italic text-xs">Chưa có bài thi</span>
                            )}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Phân trang */}
            {totalPages > 1 && (
              <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
                <span className="text-xs text-gray-500 font-medium">
                  Hiển thị {filteredStudents.length} / {analytics.total} học viên
                </span>
                <div className="flex items-center gap-2">
                  <Button 
                    variant="outline" 
                    size="icon" 
                    className="h-8 w-8"
                    disabled={page <= 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-xs font-bold px-2">Trang {page} / {totalPages}</span>
                  <Button 
                    variant="outline" 
                    size="icon" 
                    className="h-8 w-8"
                    disabled={page >= totalPages}
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        </>
      ) : null}

    </div>
  )
}
