import { useState, useEffect } from "react";
import { api } from "@/lib/api";
import type { MyCourse, MyCoursePage } from "@/types/quiz";
import { useAuthStore } from "@/store/authStore";
import { Link } from "react-router-dom";
import {
  GraduationCap,
  BookOpen,
  CheckCircle2,
  Clock,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export function StudentDashboard() {
  const { user } = useAuthStore();
  const [courses, setCourses] = useState<MyCourse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 10;

  const [stats, setStats] = useState<{
    total: number;
    completed: number;
    inProgress: number;
  }>({
    total: 0,
    completed: 0,
    inProgress: 0,
  });

  // 1. Tải số liệu thống kê tổng thể toàn bộ khóa học đã ghi danh (xử lý toàn bộ các trang nếu > 100)
  useEffect(() => {
    let isCurrent = true;

    const fetchAllCoursesForStats = async () => {
      try {
        const firstRes = await api.get("/me/courses", {
          params: { page: 1, limit: 100 },
        });
        if (!isCurrent) return;
        let allItems: MyCourse[] = firstRes.data?.items || [];
        const totalCount = firstRes.data?.total ?? allItems.length;
        const totalPages = Math.ceil(totalCount / 100);

        if (totalPages > 1) {
          const promises = [];
          for (let p = 2; p <= totalPages; p++) {
            promises.push(
              api.get("/me/courses", { params: { page: p, limit: 100 } }),
            );
          }
          const results = await Promise.all(promises);
          if (!isCurrent) return;
          for (const r of results) {
            const pageItems: MyCourse[] = r.data?.items || [];
            allItems = allItems.concat(pageItems);
          }
        }

        const completedCount = allItems.filter(
          (c) => c.courseProgress?.completed,
        ).length;
        const inProgressCount = Math.max(0, totalCount - completedCount);
        setStats({
          total: totalCount,
          completed: completedCount,
          inProgress: inProgressCount,
        });
      } catch (err) {
        console.error("Lỗi tải thống kê tổng quan My Courses:", err);
      }
    };

    fetchAllCoursesForStats();

    return () => {
      isCurrent = false;
    };
  }, []);

  // 2. Tải danh sách phân trang hiển thị ở bảng
  useEffect(() => {
    let isCurrent = true;
    setIsLoading(true);
    setErrorMessage(null);

    api
      .get("/me/courses", { params: { page, limit } })
      .then((res) => {
        if (!isCurrent) return;
        const data: MyCoursePage = res.data;
        setCourses(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => {
        if (!isCurrent) return;
        console.error("Lỗi tải My Courses:", err);
        setErrorMessage(
          "Không thể tải danh sách khóa học của bạn. Vui lòng thử lại sau.",
        );
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [page]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="student-dashboard container mx-auto px-4 sm:px-6 lg:px-8 py-8 max-w-7xl">
      {/* 1. Tiêu đề Dashboard */}
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">
          BẢNG ĐIỀU KHIỂN HỌC TẬP
        </h1>
        <p className="text-gray-600 mt-1">
          Xin chào{" "}
          <strong className="text-blue-700">{user?.name || "Học viên"}</strong>,
          theo dõi tiến độ học tập và điểm số các bài kiểm tra của bạn.
        </p>
      </div>

      {/* 2. Thẻ tóm tắt nhanh (CSS thuần) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-8">
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-lg">
            <BookOpen className="h-7 w-7" />
          </div>
          <div>
            <span className="text-xs text-gray-500 uppercase font-semibold block">
              Đã đăng ký
            </span>
            <span className="text-2xl font-extrabold text-gray-900">
              {stats.total || total} khóa
            </span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="p-3 bg-amber-50 text-amber-600 rounded-lg">
            <Clock className="h-7 w-7" />
          </div>
          <div>
            <span className="text-xs text-gray-500 uppercase font-semibold block">
              Đang học
            </span>
            <span className="text-2xl font-extrabold text-gray-900">
              {stats.inProgress} khóa
            </span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="p-3 bg-green-50 text-green-600 rounded-lg">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <div>
            <span className="text-xs text-gray-500 uppercase font-semibold block">
              Đã hoàn thành
            </span>
            <span className="text-2xl font-extrabold text-green-700">
              {stats.completed} khóa
            </span>
          </div>
        </div>
      </div>

      {/* 3. Bảng My Courses */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-200 bg-slate-50 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-blue-600" />
            <h2 className="font-bold text-gray-900 text-lg uppercase tracking-tight">
              Khóa học của tôi (My Courses)
            </h2>
          </div>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="font-semibold text-blue-600 border-blue-200 hover:bg-blue-50"
          >
            <Link to="/courses">
              Khám phá thêm khóa học <ArrowRight className="h-4 w-4 ml-1" />
            </Link>
          </Button>
        </div>

        {isLoading ? (
          <div className="py-24 text-center">
            <Loader2 className="h-10 w-10 animate-spin text-blue-600 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">
              Đang tải dữ liệu tiến độ...
            </p>
          </div>
        ) : errorMessage ? (
          <div className="p-8 text-center bg-red-50">
            <AlertCircle className="h-10 w-10 text-red-500 mx-auto mb-2" />
            <p className="text-red-700 font-medium">{errorMessage}</p>
          </div>
        ) : courses.length === 0 ? (
          <div className="py-20 text-center px-4">
            <BookOpen className="h-12 w-12 text-gray-300 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-gray-700 mb-1">
              Bạn chưa đăng ký khóa học nào
            </h3>
            <p className="text-gray-500 text-sm mb-6">
              Hãy tham khảo danh mục khóa học để bắt đầu học tập ngay hôm nay.
            </p>
            <Button
              asChild
              className="bg-blue-600 hover:bg-blue-700 font-semibold px-6"
            >
              <Link to="/courses">Khám phá khóa học</Link>
            </Button>
          </div>
        ) : (
          <div
            role="region"
            aria-label="Khóa học đã đăng ký"
            tabIndex={0}
            className="overflow-x-auto"
          >
            <table
              data-testid="my-courses-table"
              className="w-full text-left border-collapse"
            >
              <thead>
                <tr className="border-b bg-slate-100/70 text-xs text-gray-600 uppercase font-semibold">
                  <th className="py-3.5 px-6">Tên khóa học</th>
                  <th className="py-3.5 px-6 w-1/3">Tiến độ hoàn thành</th>
                  <th className="py-3.5 px-6">Điểm Quiz gần nhất</th>
                  <th className="py-3.5 px-6">Trạng thái</th>
                  <th className="py-3.5 px-6 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {courses.map((course) => {
                  const percent = course.courseProgress?.percent ?? 0;
                  const isCompleted = course.courseProgress?.completed === true;
                  const reqCount = course.courseProgress?.requiredLessons ?? 0;
                  const compCount =
                    course.courseProgress?.completedLessons ?? 0;

                  return (
                    <tr
                      key={course.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-4 px-6 font-bold text-gray-900">
                        <Link
                          to={`/courses/${course.id}`}
                          className="hover:text-blue-600 transition-colors"
                        >
                          {course.title}
                        </Link>
                      </td>

                      {/* Cột tiến độ với thanh progress bar CSS */}
                      <td className="py-4 px-6">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-gray-800">
                              {percent}%
                            </span>
                            <span className="text-gray-500">
                              {compCount} / {reqCount} bài bắt buộc
                            </span>
                          </div>
                          <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden border border-slate-200">
                            <div
                              className={`h-full transition-all duration-300 ${isCompleted ? "bg-green-500" : "bg-blue-600"}`}
                              style={{
                                width: `${Math.min(100, Math.max(0, percent))}%`,
                              }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Điểm quiz gần nhất */}
                      <td className="py-4 px-6">
                        {course.latestQuizResult ? (
                          <div>
                            <span className="font-extrabold text-blue-700 text-base">
                              {course.latestQuizResult.score} / 100
                            </span>
                            <span className="block text-xs text-gray-400 mt-0.5">
                              {new Date(
                                course.latestQuizResult.submittedAt,
                              ).toLocaleDateString("vi-VN")}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400 italic">
                            Chưa làm quiz
                          </span>
                        )}
                      </td>

                      {/* Trạng thái enrollment */}
                      <td className="py-4 px-6">
                        {isCompleted ? (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-green-100 text-green-800">
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Hoàn
                            thành
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800">
                            Đang học
                          </span>
                        )}
                      </td>

                      {/* Thao tác */}
                      <td className="py-4 px-6 text-right">
                        <Button
                          asChild
                          size="sm"
                          className="bg-blue-600 hover:bg-blue-700 font-semibold"
                        >
                          <Link to={`/courses/${course.id}`}>Tiếp tục học</Link>
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Phân trang */}
        {!isLoading && !errorMessage && totalPages > 1 && (
          <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
            <span className="text-xs text-gray-500 font-medium">
              Hiển thị {courses.length} / {total} khóa học
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                aria-label="Trang khóa học đã đăng ký trước"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs font-bold px-2">
                Trang {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                aria-label="Trang khóa học đã đăng ký sau"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
