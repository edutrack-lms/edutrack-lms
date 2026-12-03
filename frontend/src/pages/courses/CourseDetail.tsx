import { Link } from "react-router-dom";
import { coursePhotograph } from "@/lib/coursePhotos";
import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import { api } from "@/lib/api";
import axios from "axios";
import {
  PlayCircle,
  HelpCircle,
  CheckCircle2,
  ChevronDown,
  GraduationCap,
  Lock,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CourseCover } from "@/components/CourseCover";
import { VideoPlayer } from "@/components/VideoPlayer";
import { QuizPlayer } from "@/components/quiz/QuizPlayer";
import type { CourseProgressSummary } from "@/types/quiz";

interface VideoAsset {
  storageUrl?: string;
  duration?: number;
}

interface Progress {
  percent: number;
  completed: boolean;
  lastPosition: number;
}

interface Lesson {
  id: string;
  title: string;
  type: string;
  duration?: string;
  required?: boolean;
  quizId?: string | null;
  quizStatus?: "draft" | "published" | null;
  videoStatus?: "processing" | "ready" | "failed" | "none";
  videoAsset?: VideoAsset | null;
  progress?: Progress | null;
}

interface Module {
  id: string;
  title: string;
  lessons: Lesson[];
}

interface Course {
  id: string;
  title: string;
  description: string;
  instructorId: string;
  image?: string;
  category?: string;
  isEnrolled?: boolean;
  courseProgress?: CourseProgressSummary | null;
  modules: Module[];
}

export function CourseDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const [course, setCourse] = useState<Course | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isEnrolling, setIsEnrolling] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [enrollmentIssue, setEnrollmentIssue] = useState<{
    message: string;
    refreshOnly: boolean;
  } | null>(null);

  // Lưu active lesson id
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);

  // Ref lưu id khóa học hiện tại để tránh race condition khi chuyển trang
  const currentCourseIdRef = useRef(id);

  const fetchCourseData = useCallback(
    (courseId: string, signal?: AbortSignal) => {
      return api.get(`/courses/${courseId}`, { signal }).then((res) => {
        if (currentCourseIdRef.current === courseId) {
          setCourse(res.data);
        }
      });
    },
    [],
  );

  useEffect(() => {
    currentCourseIdRef.current = id;
    let isCurrent = true;
    const controller = new AbortController();

    setCourse(null);
    setActiveLessonId(null);
    setErrorMessage(null);
    setIsLoading(true);
    setIsEnrolling(false); // Reset trạng thái Enroll khi đổi course để tránh nút B bị disabled do response cũ của A
    setEnrollmentIssue(null);

    fetchCourseData(id || "", controller.signal)
      .catch((error: any) => {
        if (axios.isCancel(error) || error.name === "CanceledError") {
          return; // Bỏ qua nếu request bị hủy do đổi khóa học
        }
        if (isCurrent) {
          console.error("Lỗi lấy thông tin khóa học:", error);
          setCourse(null);
          setErrorMessage(
            "Không thể tải thông tin khóa học. Vui lòng thử lại sau.",
          );
        }
      })
      .finally(() => {
        if (isCurrent) {
          setIsLoading(false);
        }
      });

    return () => {
      isCurrent = false;
      controller.abort();
    };
  }, [id, fetchCourseData, loadAttempt]);

  // Xác định quyền xem nội dung và theo dõi tiến độ
  const isOwner =
    user?.role === "instructor" && user?.id === course?.instructorId;
  const isAdmin = user?.role === "admin";
  const isStudentEnrolled =
    user?.role === "student" && course?.isEnrolled === true;

  const canViewContent = isAdmin || isOwner || isStudentEnrolled;
  const canTrackProgress = isStudentEnrolled;

  // Ổn định callback bằng useCallback để tránh vòng lặp effect ở VideoPlayer
  const handleProgressUpdate = useCallback(
    (
      lessonId: string,
      percent: number,
      completed: boolean,
      lastPosition: number,
    ) => {
      setCourse((prev) => {
        if (!prev) return prev;
        const updatedModules = prev.modules.map((mod) => ({
          ...mod,
          lessons: mod.lessons.map((lesson) => {
            if (lesson.id === lessonId) {
              return {
                ...lesson,
                progress: {
                  ...lesson.progress,
                  percent,
                  completed,
                  lastPosition,
                },
              };
            }
            return lesson;
          }),
        }));
        return { ...prev, modules: updatedModules };
      });

      // Đồng bộ lại tổng tiến độ khóa học khi bài học hoàn thành (Điểm 8)
      if (completed && id) {
        fetchCourseData(id).catch(console.error);
      }
    },
    [id, fetchCourseData],
  );

  // Callback khi Quiz được nộp/hoàn thành -> refresh lại Course Data để lấy courseProgress mới nhất
  const handleQuizCompleted = useCallback(() => {
    if (id) {
      fetchCourseData(id).catch(console.error);
    }
  }, [id, fetchCourseData]);

  // Khi đổi bài học, activeLessonId thay đổi.
  const activeLesson =
    course?.modules
      .flatMap((m) => m.lessons)
      .find((l) => l.id === activeLessonId) || null;

  const handleEnroll = async () => {
    if (!user) {
      navigate("/login", { state: { from: `/courses/${id}` } });
      return;
    }

    const targetCourseId = id;
    let accepted = enrollmentIssue?.refreshOnly === true;
    setIsEnrolling(true);
    setEnrollmentIssue(null);
    try {
      if (!accepted) {
        try {
          await api.post(`/courses/${targetCourseId}/enroll`);
        } catch (error: any) {
          if (error.response?.status !== 409) throw error;
        }
        accepted = true;
      }
      const res = await api.get(`/courses/${targetCourseId}`);
      if (currentCourseIdRef.current === targetCourseId) {
        setCourse(res.data);
      }
    } catch (error: any) {
      if (currentCourseIdRef.current === targetCourseId) {
        setEnrollmentIssue({
          refreshOnly: accepted,
          message: accepted
            ? "Đăng ký đã được ghi nhận, nhưng chưa tải được nội dung. Vui lòng tải lại khóa học."
            : error.response?.status === 403
              ? "Bạn không có quyền đăng ký khóa học này."
              : "Không thể đăng ký khóa học. Vui lòng thử lại.",
        });
      }
    } finally {
      if (currentCourseIdRef.current === targetCourseId) {
        setIsEnrolling(false);
      }
    }
  };

  // Render khu vực Hero / Player
  const renderHeroSection = () => {
    if (!course) return null;

    if (activeLesson) {
      if (!canViewContent) {
        return (
          <div className="w-full bg-slate-900 aspect-video flex flex-col items-center justify-center text-white p-6 text-center">
            <Lock className="h-16 w-16 text-slate-400 mb-4" />
            <h2 className="text-2xl font-bold mb-2">
              Cần Enroll để xem nội dung
            </h2>
            <p className="text-slate-400 mb-6">
              Bạn phải đăng ký khóa học này để có thể xem bài học "
              {activeLesson.title}".
            </p>
          </div>
        );
      }

      // 1. Trường hợp bài học là VIDEO
      if (activeLesson.type === "video") {
        const vStatus = activeLesson.videoStatus;
        const asset = activeLesson.videoAsset;

        if (vStatus === "processing") {
          return (
            <div className="w-full bg-slate-900 aspect-video flex flex-col items-center justify-center text-white text-center p-6">
              <Loader2 className="h-12 w-12 animate-spin text-blue-500 mb-4" />
              <p>Video đang được xử lý (Processing). Vui lòng quay lại sau!</p>
            </div>
          );
        }

        if (vStatus === "failed") {
          return (
            <div className="w-full bg-slate-900 aspect-video flex flex-col items-center justify-center text-white text-center p-6">
              <AlertCircle className="h-12 w-12 text-red-500 mb-4" />
              <p>Video xử lý thất bại (Failed). Vui lòng liên hệ giảng viên.</p>
            </div>
          );
        }

        if (vStatus === "ready" && asset?.storageUrl) {
          return (
            <VideoPlayer
              key={activeLesson.id}
              lessonId={activeLesson.id}
              url={asset.storageUrl}
              durationFromDB={asset.duration || 0}
              lastPosition={activeLesson.progress?.lastPosition || 0}
              onProgressUpdate={handleProgressUpdate}
              canTrackProgress={canTrackProgress}
            />
          );
        }

        return (
          <div className="w-full bg-slate-900 aspect-video flex flex-col items-center justify-center text-white text-center p-6">
            <AlertCircle className="h-12 w-12 text-slate-400 mb-4" />
            <p>Chưa có video cho bài học này.</p>
          </div>
        );
      }

      // 2. Trường hợp bài học là QUIZ
      if (activeLesson.type === "quiz") {
        if (!activeLesson.quizId) {
          return (
            <div className="w-full bg-slate-900 aspect-video flex flex-col items-center justify-center text-white text-center p-6">
              <HelpCircle className="h-12 w-12 text-blue-400 mb-4" />
              <p className="text-lg font-semibold mb-2">{activeLesson.title}</p>
              <p className="text-slate-400">
                Bài kiểm tra này chưa được khởi tạo đề thi.
              </p>
            </div>
          );
        }

        return (
          <div className="quiz-stage w-full bg-slate-50 p-4 sm:p-6">
            <QuizPlayer
              key={activeLesson.id}
              quizId={activeLesson.quizId}
              lessonTitle={activeLesson.title}
              canTrackProgress={canTrackProgress}
              onQuizCompleted={handleQuizCompleted}
            />
          </div>
        );
      }

      // 3. Loại bài học khác
      return (
        <div className="w-full bg-slate-900 aspect-video flex flex-col items-center justify-center text-white p-6 text-center">
          <HelpCircle className="h-12 w-12 text-orange-500 mb-4" />
          <p>Tài liệu hoặc định dạng bài học hiện chưa được hỗ trợ.</p>
        </div>
      );
    }

    // Default Hero Banner
    return (
      <div className="w-full h-64 sm:h-80 bg-gray-100 relative flex items-center justify-center">
        <CourseCover
          title={course.title}
          category={course.category}
          image={
            course.image || coursePhotograph(course.title, course.category)
          }
        />
      </div>
    );
  };

  if (isLoading) {
    return (
      <div role="status" className="p-12 text-center">
        <Loader2 className="h-10 w-10 animate-spin text-blue-600 mx-auto" />
        <p>Đang tải khóa học...</p>
      </div>
    );
  }

  if (errorMessage || !course) {
    return (
      <div role="alert" className="p-8 text-center">
        <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
        <div className="text-xl text-red-600 font-semibold">
          {errorMessage || "Không tìm thấy khóa học!"}
        </div>
        <Button
          className="mt-4"
          onClick={() => setLoadAttempt((value) => value + 1)}
        >
          Thử lại
        </Button>
      </div>
    );
  }

  return (
    <div className="course-detail page-width">
      <nav className="course-breadcrumb" aria-label="Đường dẫn">
        <Link to="/courses">Thư viện khóa học</Link>
        <span aria-hidden="true">/</span>
        <span>{course.title}</span>
      </nav>
      {/* TIẾN ĐỘ TOÀN KHÓA HỌC (FR-16, D3) */}
      {course.courseProgress && canViewContent && (
        <div className="course-progress glass p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-3">
              <span className="font-extrabold text-gray-900 text-base">
                Tiến độ khóa học:
              </span>
              <span className="text-base font-bold text-blue-600">
                {course.courseProgress.percent}%
              </span>
              {course.courseProgress.completed && (
                <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-bold bg-green-100 text-green-800">
                  <CheckCircle2 className="w-4 h-4 mr-1 text-green-600" /> ĐÃ
                  HOÀN THÀNH
                </span>
              )}
            </div>
            <div className="text-xs text-gray-500 font-medium">
              Đã hoàn thành {course.courseProgress.completedLessons} /{" "}
              {course.courseProgress.requiredLessons} bài học bắt buộc
            </div>
          </div>

          {/* Thanh progress bar thuần CSS */}
          <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden border border-slate-200">
            <div
              className={`h-full transition-all duration-500 ${course.courseProgress.completed ? "bg-green-500" : "bg-blue-600"}`}
              style={{
                width: `${Math.min(100, Math.max(0, course.courseProgress.percent))}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* 1. HERO SECTION / PLAYER */}
      <div className="course-main glass overflow-hidden">
        {renderHeroSection()}

        <div className="p-6 sm:p-8">
          <h1 className="min-w-0 break-words text-3xl sm:text-4xl font-extrabold text-gray-900 tracking-tight uppercase mb-2">
            {activeLesson ? activeLesson.title : course.title}
          </h1>
          {!activeLesson && (
            <div className="flex flex-wrap items-center gap-2 text-lg text-gray-600 mb-8">
              <GraduationCap className="h-6 w-6 text-blue-600" />
              <span className="min-w-0 break-words font-medium">
                {course.category || "Khóa học trực tuyến"}
              </span>
            </div>
          )}

          {enrollmentIssue && (
            <p role="alert" className="mt-4 text-red-700">
              {enrollmentIssue.message}
            </p>
          )}
          {(!user || user.role === "student") && !canViewContent && (
            <Button
              onClick={handleEnroll}
              disabled={isEnrolling}
              className="bg-blue-600 hover:bg-blue-700 h-12 px-8 text-lg font-bold transition-all shadow-md hover:shadow-lg mt-4"
            >
              {isEnrolling
                ? "ĐANG XỬ LÝ..."
                : !user
                  ? "Đăng nhập để đăng ký"
                  : enrollmentIssue?.refreshOnly
                    ? "TẢI LẠI KHÓA HỌC"
                    : "ENROLL NOW"}
            </Button>
          )}
          {user?.role === "student" && canViewContent && !activeLesson && (
            <Button
              disabled
              className="bg-green-600 hover:bg-green-600 opacity-100 h-12 px-8 text-lg font-bold mt-4"
            >
              <CheckCircle2 className="mr-2 h-5 w-5" />
              ĐÃ ĐĂNG KÝ
            </Button>
          )}
        </div>
      </div>

      {/* 2. ABOUT THIS COURSE */}
      {!activeLesson && (
        <div className="course-about glass">
          <h2 className="text-2xl font-bold text-gray-900 uppercase mb-4 tracking-tight">
            About this course
          </h2>
          <p className="text-gray-700 text-lg leading-relaxed">
            {course.description || "Chưa có mô tả."}
          </p>
        </div>
      )}

      {/* 3. COURSE CONTENT (Modules & Lessons) */}
      <aside className="course-syllabus glass" aria-label="Nội dung khóa học">
        <h2 className="text-2xl font-bold text-gray-900 uppercase mb-6 tracking-tight">
          Course Content (Modules & Lessons)
        </h2>

        <div className="flex flex-col gap-4">
          {course.modules.map((module, index) => (
            <details
              key={module.id}
              className="group bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden mb-3"
              open={index === 0}
            >
              <summary className="flex items-center gap-3 p-4 bg-slate-50 cursor-pointer hover:bg-slate-100 transition-colors font-semibold text-lg text-gray-900 list-none">
                <ChevronDown className="h-5 w-5 text-gray-600 transition-transform group-open:-rotate-180" />
                {module.title}
              </summary>

              <div className="border-t border-gray-100 bg-white">
                <ul className="flex flex-col">
                  {module.lessons?.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setActiveLessonId(item.id)}
                        className={`flex w-full items-center gap-4 p-4 text-left cursor-pointer border-b border-gray-50 transition-colors ${activeLessonId === item.id ? "bg-blue-50" : "hover:bg-gray-50"}`}
                      >
                        {item.type === "video" ? (
                          <PlayCircle
                            className={`h-6 w-6 flex-shrink-0 ${activeLessonId === item.id ? "text-blue-600" : "text-blue-500"}`}
                          />
                        ) : (
                          <HelpCircle
                            className={`h-6 w-6 flex-shrink-0 ${activeLessonId === item.id ? "text-purple-600" : "text-purple-500"}`}
                          />
                        )}

                        <div className="flex min-w-0 flex-col w-full">
                          <div className="flex items-center justify-between">
                            <span
                              className={`min-w-0 break-words font-medium ${activeLessonId === item.id ? "text-blue-800" : "text-gray-700"}`}
                            >
                              {item.title}{" "}
                              {item.duration && (
                                <span className="text-gray-500 font-normal">
                                  ({item.duration})
                                </span>
                              )}
                            </span>
                            {item.type === "quiz" &&
                              item.quizStatus === "draft" && (
                                <span className="text-xs bg-amber-100 text-amber-800 px-2 py-0.5 rounded font-medium">
                                  Bản nháp
                                </span>
                              )}
                          </div>

                          {canViewContent && item.progress && (
                            <div className="flex justify-between items-center mt-1 w-full">
                              <span className="text-xs text-slate-500">
                                {item.type === "video"
                                  ? `Đã xem: ${item.progress.percent}%`
                                  : `Tiến độ: ${item.progress.percent}%`}
                              </span>
                              {item.progress.completed && (
                                <CheckCircle2 className="h-5 w-5 text-green-500" />
                              )}
                            </div>
                          )}
                        </div>
                      </button>
                    </li>
                  ))}
                  {(!module.lessons || module.lessons.length === 0) && (
                    <li className="p-4 text-slate-500 italic">
                      Chưa có bài học nào trong module này.
                    </li>
                  )}
                </ul>
              </div>
            </details>
          ))}
        </div>
      </aside>
    </div>
  );
}
