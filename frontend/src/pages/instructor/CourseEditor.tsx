import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { api } from "@/lib/api";
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Plus,
  HelpCircle,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QuizEditor } from "@/components/quiz/QuizEditor";
import type { QuizDefinition } from "@/types/quiz";

type Lesson = {
  id: string;
  title: string;
  type: "video" | "quiz";
  quizId?: string | null;
  quizStatus?: "draft" | "published" | null;
  contentUrl?: string;
  content?: string;
  orderIndex?: number;
  required?: boolean;
};

type Module = {
  id: string;
  title: string;
  orderIndex?: number;
  lessons: Lesson[];
};

interface Course {
  id: string;
  title: string;
  description?: string;
  instructorId: string;
  status?: string;
  modules: Module[];
}

export function CourseEditor() {
  const { id } = useParams<{ id: string }>();
  const [course, setCourse] = useState<Course | null>(null);
  const [modules, setModules] = useState<Module[]>([]);
  const [activeModuleId, setActiveModuleId] = useState<string>("");
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Tải thông tin khóa học thật theo route :id
  useEffect(() => {
    if (!id) return;
    let isCurrent = true;
    setIsLoading(true);
    setErrorMessage(null);

    api
      .get(`/courses/${id}`)
      .then((res) => {
        if (!isCurrent) return;
        const courseData: Course = res.data;
        setCourse(courseData);
        const mods = courseData.modules || [];
        setModules(mods);
        if (mods.length > 0) {
          setActiveModuleId(mods[0].id);
          if (mods[0].lessons?.length > 0) {
            setActiveLessonId(mods[0].lessons[0].id);
          }
        }
      })
      .catch((err) => {
        if (!isCurrent) return;
        console.error("Lỗi tải thông tin khóa học:", err);
        setErrorMessage(
          err.response?.data?.message || "Không thể tải thông tin khóa học.",
        );
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [id]);

  // Lấy lesson đang được chọn để bind vào Form
  const getActiveLesson = () => {
    for (const m of modules) {
      const found = m.lessons?.find((l) => l.id === activeLessonId);
      if (found) return found;
    }
    return null;
  };
  const activeLesson = getActiveLesson();

  // Xử lý thay đổi dữ liệu trong form
  const handleLessonUpdate = (field: keyof Lesson, value: any) => {
    setModules((prev) =>
      prev.map((m) => ({
        ...m,
        lessons: m.lessons.map((l) =>
          l.id === activeLessonId ? { ...l, [field]: value } : l,
        ),
      })),
    );
  };

  // Khi Quiz được tạo hoặc cập nhật từ QuizEditor, cập nhật quizId thật vào lesson
  const handleQuizUpdated = (quiz: QuizDefinition) => {
    setModules((prev) =>
      prev.map((m) => ({
        ...m,
        lessons: m.lessons.map((l) =>
          l.id === activeLessonId
            ? { ...l, quizId: quiz.id, quizStatus: quiz.status }
            : l,
        ),
      })),
    );
  };

  const handleSaveDraft = async () => {
    if (!id) return;
    try {
      await api.patch(`/courses/${id}`, { title: course?.title });
      alert("Đã lưu thông tin khóa học!");
    } catch (err: any) {
      alert(
        "Lỗi lưu khóa học: " + (err.response?.data?.message || err.message),
      );
    }
  };

  const handlePublish = async () => {
    if (!id) return;
    try {
      await api.post(`/courses/${id}/publish`);
      alert("Đã xuất bản khóa học!");
    } catch (err: any) {
      alert("Lỗi xuất bản: " + (err.response?.data?.message || err.message));
    }
  };

  if (isLoading) {
    return (
      <div className="py-24 text-center">
        <Loader2 className="h-10 w-10 animate-spin text-blue-600 mx-auto mb-3" />
        <p className="text-gray-500 font-medium">
          Đang tải cấu trúc khóa học...
        </p>
      </div>
    );
  }

  if (errorMessage || !course) {
    return (
      <div className="p-8 text-center bg-red-50 rounded-xl border border-red-200 max-w-2xl mx-auto my-12">
        <AlertCircle className="h-10 w-10 text-red-500 mx-auto mb-2" />
        <p className="text-red-700 font-semibold">
          {errorMessage || "Không tìm thấy khóa học."}
        </p>
      </div>
    );
  }

  return (
    <div className="course-editor max-w-7xl mx-auto pb-20">
      {/* 1. Page Header & Actions */}
      <div className="mb-6">
        <h1 className="text-3xl font-extrabold text-[#1a2b4b] mb-4">
          EDIT COURSE: {course.title}
        </h1>
        <div className="flex gap-3">
          <Button
            variant="outline"
            onClick={handleSaveDraft}
            className="font-semibold px-6 h-10 border-slate-300"
          >
            Save Draft
          </Button>
          <Button
            onClick={handlePublish}
            className="bg-[#1b64f2] hover:bg-blue-700 font-semibold px-6 h-10"
          >
            Publish Course
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* CỘT TRÁI: COURSE STRUCTURE */}
        <div className="editor-syllabus lg:col-span-5 bg-white border border-slate-200 rounded-md shadow-sm h-fit">
          <div className="p-4 border-b border-slate-200 bg-slate-50 rounded-t-md">
            <h2 className="text-lg font-bold text-[#1a2b4b]">
              COURSE STRUCTURE
            </h2>
          </div>

          <div className="p-4 space-y-4">
            {modules.map((mod) => (
              <div key={mod.id} className="border border-transparent">
                {/* Module Header */}
                <button
                  type="button"
                  aria-expanded={activeModuleId === mod.id}
                  className="flex w-full text-left items-center gap-2 cursor-pointer mb-2"
                  onClick={() =>
                    setActiveModuleId(activeModuleId === mod.id ? "" : mod.id)
                  }
                >
                  {activeModuleId === mod.id ? (
                    <ChevronDown className="h-5 w-5 text-blue-600" />
                  ) : (
                    <ChevronRight className="h-5 w-5 text-slate-500" />
                  )}
                  <span className="font-bold text-[#1a2b4b] text-base">
                    {mod.title}
                  </span>
                </button>

                {/* Lessons List */}
                {activeModuleId === mod.id && (
                  <div className="ml-5 border-l-2 border-slate-100 pl-4 space-y-2 mb-4">
                    {mod.lessons?.map((lesson) => (
                      <button
                        type="button"
                        aria-pressed={activeLessonId === lesson.id}
                        key={lesson.id}
                        onClick={() => setActiveLessonId(lesson.id)}
                        className={`flex w-full text-left items-center gap-3 p-2.5 rounded-md cursor-pointer transition-colors ${
                          activeLessonId === lesson.id
                            ? "bg-[#eef2ff] border border-blue-100"
                            : "hover:bg-slate-50 border border-transparent"
                        }`}
                      >
                        {lesson.type === "video" ? (
                          <FileText
                            className={`h-5 w-5 ${activeLessonId === lesson.id ? "text-blue-600" : "text-slate-500"}`}
                          />
                        ) : (
                          <HelpCircle
                            className={`h-5 w-5 ${activeLessonId === lesson.id ? "text-purple-600" : "text-purple-500"}`}
                          />
                        )}
                        <span
                          className={`text-sm ${activeLessonId === lesson.id ? "font-medium text-blue-900" : "text-slate-700"}`}
                        >
                          {lesson.title} {lesson.type === "quiz" && "(Quiz)"}
                        </span>
                      </button>
                    ))}

                    {/* Add Lesson Button */}
                    <button
                      disabled
                      title="Chức năng này chưa khả dụng trong giao diện hiện tại"
                      className="flex items-center justify-center gap-2 w-full mt-2 py-2 border border-blue-200 bg-slate-50/50 hover:bg-slate-50 rounded text-sm text-slate-700 font-medium"
                    >
                      <Plus className="h-4 w-4 text-blue-600" /> Add Lesson/Quiz
                    </button>
                  </div>
                )}
              </div>
            ))}

            {/* Add Module Button */}
            <div className="pt-2 border-t border-slate-100">
              <button
                disabled
                title="Chức năng này chưa khả dụng trong giao diện hiện tại"
                className="flex items-center justify-center gap-2 w-full py-2 border border-blue-200 bg-slate-50/50 hover:bg-slate-50 rounded text-sm text-[#1a2b4b] font-bold"
              >
                <Plus className="h-4 w-4 text-blue-600" /> Add Module
              </button>
            </div>
          </div>
        </div>

        {/* CỘT PHẢI: CONTENT EDITOR */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md shadow-sm h-fit">
          <div className="p-4 border-b border-slate-200 bg-slate-50 rounded-t-md">
            <h2 className="text-lg font-bold text-[#1a2b4b]">CONTENT EDITOR</h2>
          </div>

          <div className="p-6">
            {activeLesson ? (
              <div className="space-y-6">
                {/* Title */}
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label
                    htmlFor="lesson-title"
                    className="text-right font-bold text-slate-900"
                  >
                    Title:
                  </Label>
                  <Input
                    id="lesson-title"
                    className="col-span-3 border-slate-300"
                    value={activeLesson.title}
                    onChange={(e) =>
                      handleLessonUpdate("title", e.target.value)
                    }
                  />
                </div>

                {/* Type */}
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label className="text-right font-bold text-slate-900">
                    Type:
                  </Label>
                  <div className="col-span-3 flex items-center gap-6">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="type"
                        value="video"
                        className="w-4 h-4 text-blue-600 border-slate-300 focus:ring-blue-500"
                        checked={activeLesson.type === "video"}
                        onChange={(e) =>
                          handleLessonUpdate("type", e.target.value)
                        }
                      />
                      <span className="text-slate-900">Video</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="type"
                        value="quiz"
                        className="w-4 h-4 text-blue-600 border-slate-300 focus:ring-blue-500"
                        checked={activeLesson.type === "quiz"}
                        onChange={(e) =>
                          handleLessonUpdate("type", e.target.value)
                        }
                      />
                      <span className="text-slate-900">Quiz</span>
                    </label>
                  </div>
                </div>

                {/* Phần dành cho VIDEO */}
                {activeLesson.type === "video" && (
                  <>
                    <div className="grid grid-cols-4 items-center gap-4">
                      <Label className="text-right font-bold text-slate-900">
                        Upload Video:
                      </Label>
                      <div className="col-span-3 flex items-center gap-0 border border-slate-300 rounded-md overflow-hidden">
                        <button
                          disabled
                          title="Chức năng tải video chưa khả dụng trong giao diện hiện tại"
                          className="bg-slate-100 hover:bg-slate-200 border-r border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 whitespace-nowrap"
                        >
                          Choose File...
                        </button>
                        <div className="px-3 py-2 text-sm text-slate-600 flex-1 truncate bg-white">
                          {activeLesson.contentUrl || "No file chosen"}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <Label
                        htmlFor="lesson-content"
                        className="font-bold text-slate-900 block"
                      >
                        Content (Description):
                      </Label>
                      <textarea
                        id="lesson-content"
                        className="w-full h-40 p-3 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none text-slate-700"
                        placeholder="Nhập text mô tả bài học..."
                        value={activeLesson.content || ""}
                        onChange={(e) =>
                          handleLessonUpdate("content", e.target.value)
                        }
                      />
                    </div>
                  </>
                )}

                {/* Phần dành cho QUIZ: Render QuizEditor component với UUID thật */}
                {activeLesson.type === "quiz" && (
                  <div className="pt-4 border-t border-slate-200">
                    <QuizEditor
                      key={activeLesson.id}
                      lessonId={activeLesson.id}
                      existingQuizId={activeLesson.quizId}
                      onQuizUpdated={handleQuizUpdated}
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-20 text-slate-500">
                Vui lòng chọn một bài học ở cột bên trái để chỉnh sửa.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
