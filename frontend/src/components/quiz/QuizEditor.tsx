import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import type {
  QuizDefinition,
  QuizDefinitionInput,
  QuizQuestionInput,
} from "@/types/quiz";
import {
  Plus,
  Trash2,
  Save,
  Send,
  AlertCircle,
  CheckCircle2,
  Lock,
  Loader2,
  HelpCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface QuizEditorProps {
  lessonId: string;
  existingQuizId?: string | null;
  onQuizUpdated?: (quiz: QuizDefinition) => void;
}

export function QuizEditor({
  lessonId,
  existingQuizId,
  onQuizUpdated,
}: QuizEditorProps) {
  const [quizId, setQuizId] = useState<string | null>(existingQuizId || null);
  const [title, setTitle] = useState("Bài kiểm tra kiến thức");
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [status, setStatus] = useState<"draft" | "published">("draft");
  const [questions, setQuestions] = useState<QuizQuestionInput[]>([
    {
      text: "Câu hỏi 1",
      type: "single",
      points: 10,
      options: [
        { text: "Đáp án A", isCorrect: true },
        { text: "Đáp án B", isCorrect: false },
      ],
    },
  ]);

  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isLocked, setIsLocked] = useState(false); // Bị khóa nếu đã có sinh viên làm bài (409 QUIZ_LOCKED)
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // 1. Tải thông tin đề nếu đã có quizId
  const loadQuiz = useCallback(async (idToLoad: string) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await api.get(`/quizzes/${idToLoad}`);
      const data: QuizDefinition = res.data;
      setTitle(data.title);
      setMaxAttempts(data.maxAttempts);
      setStatus(data.status);
      if (data.questions && data.questions.length > 0) {
        setQuestions(
          data.questions.map((q) => ({
            text: q.text,
            type: q.type,
            points: q.points,
            options: q.options.map((o) => ({
              text: o.text,
              isCorrect: o.isCorrect === true,
            })),
          })),
        );
      }
    } catch (err: any) {
      console.error("Lỗi tải thông tin Quiz:", err);
      setErrorMessage("Không thể tải thông tin bài kiểm tra.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (existingQuizId) {
      setQuizId(existingQuizId);
      loadQuiz(existingQuizId);
    }
  }, [existingQuizId, loadQuiz]);

  // Thao tác chỉnh sửa câu hỏi & đáp án
  const handleAddQuestion = () => {
    if (isLocked) return;
    setQuestions((prev) => [
      ...prev,
      {
        text: `Câu hỏi ${prev.length + 1}`,
        type: "single",
        points: 10,
        options: [
          { text: "Đáp án A", isCorrect: true },
          { text: "Đáp án B", isCorrect: false },
        ],
      },
    ]);
  };

  const handleRemoveQuestion = (qIndex: number) => {
    if (isLocked) return;
    if (questions.length <= 1) {
      alert("Bài thi cần tối thiểu 1 câu hỏi.");
      return;
    }
    setQuestions((prev) => prev.filter((_, idx) => idx !== qIndex));
  };

  const handleQuestionChange = (
    qIndex: number,
    field: keyof QuizQuestionInput,
    value: any,
  ) => {
    if (isLocked) return;
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex) return q;
        if (field === "type" && value === "single") {
          // Khi chuyển sang single choice, đảm bảo chỉ có 1 đáp án đúng
          let foundFirst = false;
          const updatedOptions = q.options.map((opt) => {
            if (opt.isCorrect && !foundFirst) {
              foundFirst = true;
              return opt;
            }
            return { ...opt, isCorrect: false };
          });
          if (!foundFirst && updatedOptions.length > 0) {
            updatedOptions[0].isCorrect = true;
          }
          return { ...q, type: value, options: updatedOptions };
        }
        return { ...q, [field]: value };
      }),
    );
  };

  const handleAddOption = (qIndex: number) => {
    if (isLocked) return;
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex) return q;
        if (q.options.length >= 20) {
          alert("Một câu hỏi có tối đa 20 lựa chọn.");
          return q;
        }
        return {
          ...q,
          options: [
            ...q.options,
            {
              text: `Đáp án ${String.fromCharCode(65 + q.options.length)}`,
              isCorrect: false,
            },
          ],
        };
      }),
    );
  };

  const handleRemoveOption = (qIndex: number, oIndex: number) => {
    if (isLocked) return;
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex) return q;
        if (q.options.length <= 2) {
          alert("Một câu hỏi cần tối thiểu 2 lựa chọn.");
          return q;
        }
        return {
          ...q,
          options: q.options.filter((_, oIdx) => oIdx !== oIndex),
        };
      }),
    );
  };

  const handleOptionChange = (qIndex: number, oIndex: number, text: string) => {
    if (isLocked) return;
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex) return q;
        return {
          ...q,
          options: q.options.map((opt, oIdx) =>
            oIdx === oIndex ? { ...opt, text } : opt,
          ),
        };
      }),
    );
  };

  const handleOptionCorrectToggle = (qIndex: number, oIndex: number) => {
    if (isLocked) return;
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex) return q;
        if (q.type === "single") {
          return {
            ...q,
            options: q.options.map((opt, oIdx) => ({
              ...opt,
              isCorrect: oIdx === oIndex,
            })),
          };
        } else {
          // multiple choice
          return {
            ...q,
            options: q.options.map((opt, oIdx) =>
              oIdx === oIndex ? { ...opt, isCorrect: !opt.isCorrect } : opt,
            ),
          };
        }
      }),
    );
  };

  // Validate form trước khi lưu
  const validateForm = (): boolean => {
    if (!title.trim()) {
      setErrorMessage("Vui lòng nhập tiêu đề bài kiểm tra.");
      return false;
    }
    if (maxAttempts < 1) {
      setErrorMessage("Số lượt làm bài tối đa phải từ 1 trở lên.");
      return false;
    }
    if (questions.length === 0) {
      setErrorMessage("Cần ít nhất 1 câu hỏi.");
      return false;
    }
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.text.trim()) {
        setErrorMessage(`Câu hỏi số ${i + 1} chưa có nội dung.`);
        return false;
      }
      if (q.options.length < 2) {
        setErrorMessage(`Câu hỏi số ${i + 1} phải có ít nhất 2 đáp án.`);
        return false;
      }
      const hasCorrect = q.options.some((o) => o.isCorrect);
      if (!hasCorrect) {
        setErrorMessage(`Câu hỏi số ${i + 1} chưa chọn đáp án đúng nào.`);
        return false;
      }
      for (let j = 0; j < q.options.length; j++) {
        if (!q.options[j].text.trim()) {
          setErrorMessage(
            `Câu hỏi số ${i + 1}, đáp án số ${j + 1} chưa có nội dung.`,
          );
          return false;
        }
      }
    }
    return true;
  };

  // Lưu bản nháp (Create hoặc Update)
  const handleSaveDraft = async () => {
    if (isLocked) return;
    if (!validateForm()) return;

    setIsSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const payload: QuizDefinitionInput = {
      title,
      maxAttempts,
      questions,
    };

    try {
      let savedQuiz: QuizDefinition;
      if (!quizId) {
        // Tạo mới
        const res = await api.post(`/lessons/${lessonId}/quiz`, payload);
        savedQuiz = res.data;
        setQuizId(savedQuiz.id);
      } else {
        // Cập nhật
        const res = await api.put(`/quizzes/${quizId}`, payload);
        savedQuiz = res.data;
      }
      setStatus(savedQuiz.status);
      setSuccessMessage("Đã lưu bản nháp đề thi thành công!");
      if (onQuizUpdated) onQuizUpdated(savedQuiz);
    } catch (err: any) {
      console.error("Lỗi lưu đề Quiz:", err);
      if (err.response?.status === 409) {
        setIsLocked(true);
        setErrorMessage(
          "Bài kiểm tra đã có học viên làm bài, nội dung đề đã bị khóa vĩnh viễn để bảo toàn lịch sử.",
        );
      } else {
        setErrorMessage(
          err.response?.data?.message ||
            "Không thể lưu đề thi. Vui lòng thử lại.",
        );
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Xuất bản đề thi (Publish)
  const handlePublish = async () => {
    if (isLocked) return;
    if (!validateForm()) return;

    setIsPublishing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      let activeQId = quizId;
      if (!activeQId) {
        // Lưu trước nếu chưa tạo
        const createRes = await api.post(`/lessons/${lessonId}/quiz`, {
          title,
          maxAttempts,
          questions,
        });
        activeQId = createRes.data.id;
        setQuizId(activeQId);
      } else {
        // Đảm bảo update nội dung mới nhất
        await api.put(`/quizzes/${activeQId}`, {
          title,
          maxAttempts,
          questions,
        });
      }

      // Gọi publish
      const pubRes = await api.post(`/quizzes/${activeQId}/publish`);
      setStatus("published");
      setSuccessMessage(
        "Bài kiểm tra đã được xuất bản (Published) thành công!",
      );
      if (onQuizUpdated) onQuizUpdated(pubRes.data);
    } catch (err: any) {
      console.error("Lỗi xuất bản Quiz:", err);
      if (err.response?.status === 409) {
        setIsLocked(true);
        setErrorMessage("Bài kiểm tra đã bị khóa, không thể xuất bản lại.");
      } else {
        setErrorMessage(
          err.response?.data?.message || "Không thể xuất bản bài kiểm tra.",
        );
      }
    } finally {
      setIsPublishing(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 text-center bg-white rounded-lg border">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600 mx-auto mb-2" />
        <p className="text-gray-500 text-sm">Đang tải đề thi...</p>
      </div>
    );
  }

  return (
    <div className="quiz-editor space-y-6">
      {/* Header trạng thái */}
      <div className="quiz-editor-header flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 bg-slate-50 border border-slate-200 rounded-lg">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-6 w-6 text-purple-600" />
          <div>
            <h3 className="font-bold text-gray-900 text-lg">
              BIÊN TẬP ĐỀ THI QUIZ
            </h3>
            <span className="text-xs text-gray-500">
              Trạng thái:{" "}
              <strong
                className={
                  status === "published" ? "text-green-600" : "text-amber-600"
                }
              >
                {status === "published"
                  ? "Đã xuất bản (Published)"
                  : "Bản nháp (Draft)"}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            data-testid="save-draft-quiz-btn"
            variant="outline"
            onClick={handleSaveDraft}
            disabled={isSaving || isPublishing || isLocked}
            className="font-semibold"
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Lưu bản nháp
          </Button>
          <Button
            data-testid="publish-quiz-btn"
            onClick={handlePublish}
            disabled={isSaving || isPublishing || isLocked}
            className="bg-blue-600 hover:bg-blue-700 font-bold"
          >
            {isPublishing ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Send className="h-4 w-4 mr-2" />
            )}
            Xuất bản Quiz
          </Button>
        </div>
      </div>

      {isLocked && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-3 text-amber-800 text-sm">
          <Lock className="h-5 w-5 text-amber-600 flex-shrink-0" />
          <span>
            <strong>Đề thi đã bị khóa:</strong> Bài kiểm tra này đã có học viên
            làm bài. Theo quy định bảo toàn lịch sử chấm điểm, bạn không thể
            chỉnh sửa câu hỏi hay số lượt làm bài.
          </span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-red-700 text-sm"
        >
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-center gap-2 text-green-700 text-sm"
        >
          <CheckCircle2 className="h-5 w-5 text-green-600 flex-shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Cấu hình chung của Quiz */}
      <div className="p-5 bg-white border border-slate-200 rounded-lg space-y-4">
        <h4 className="font-bold text-gray-800 text-sm uppercase">
          Cấu hình chung
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 space-y-1.5">
            <Label
              htmlFor={`quiz-title-${lessonId}`}
              className="font-semibold text-slate-700"
            >
              Tiêu đề Quiz:
            </Label>
            <Input
              id={`quiz-title-${lessonId}`}
              value={title}
              disabled={isLocked}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nhập tên bài kiểm tra..."
              className="border-slate-300"
            />
          </div>
          <div className="space-y-1.5">
            <Label
              htmlFor={`quiz-attempts-${lessonId}`}
              className="font-semibold text-slate-700"
            >
              Số lượt làm bài tối đa:
            </Label>
            <Input
              id={`quiz-attempts-${lessonId}`}
              type="number"
              min={1}
              value={maxAttempts}
              disabled={isLocked}
              onChange={(e) =>
                setMaxAttempts(Math.max(1, parseInt(e.target.value) || 1))
              }
              className="border-slate-300"
            />
          </div>
        </div>
      </div>

      {/* Danh sách câu hỏi */}
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-gray-800 text-base uppercase">
            Danh sách câu hỏi ({questions.length})
          </h4>
          <Button
            variant="outline"
            size="sm"
            onClick={handleAddQuestion}
            disabled={isLocked}
            className="text-blue-600 border-blue-200 hover:bg-blue-50"
          >
            <Plus className="h-4 w-4 mr-1" /> Thêm câu hỏi
          </Button>
        </div>

        {questions.map((q, qIdx) => (
          <div
            key={qIdx}
            className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs space-y-4"
          >
            {/* Header câu hỏi */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <span className="font-bold text-blue-900">
                Câu hỏi {qIdx + 1}
              </span>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 font-medium">
                    Điểm:
                  </span>
                  <Input
                    aria-label={`Điểm câu hỏi ${qIdx + 1}`}
                    type="number"
                    min={1}
                    max={999}
                    value={q.points}
                    disabled={isLocked}
                    onChange={(e) =>
                      handleQuestionChange(
                        qIdx,
                        "points",
                        Math.max(1, parseInt(e.target.value) || 1),
                      )
                    }
                    className="w-20 h-8 text-xs border-slate-300"
                  />
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Xóa câu hỏi ${qIdx + 1}`}
                  onClick={() => handleRemoveQuestion(qIdx)}
                  disabled={isLocked}
                  className="text-red-500 hover:text-red-700 hover:bg-red-50 h-8 w-8"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Nội dung câu hỏi */}
            <div className="space-y-1.5">
              <Label
                htmlFor={`question-${lessonId}-${qIdx}`}
                className="text-xs font-semibold text-slate-600"
              >
                Nội dung câu hỏi:
              </Label>
              <textarea
                id={`question-${lessonId}-${qIdx}`}
                value={q.text}
                disabled={isLocked}
                onChange={(e) =>
                  handleQuestionChange(qIdx, "text", e.target.value)
                }
                placeholder="Nhập câu hỏi tại đây..."
                rows={2}
                className="w-full p-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none resize-none"
              />
            </div>

            {/* Loại câu hỏi */}
            <div className="flex items-center gap-6">
              <Label className="text-xs font-semibold text-slate-600">
                Loại trắc nghiệm:
              </Label>
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name={`qtype-${qIdx}`}
                  checked={q.type === "single"}
                  disabled={isLocked}
                  onChange={() => handleQuestionChange(qIdx, "type", "single")}
                  className="text-blue-600"
                />
                Một đáp án đúng (Single Choice)
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name={`qtype-${qIdx}`}
                  checked={q.type === "multiple"}
                  disabled={isLocked}
                  onChange={() =>
                    handleQuestionChange(qIdx, "type", "multiple")
                  }
                  className="text-blue-600"
                />
                Nhiều đáp án đúng (Multiple Choice)
              </label>
            </div>

            {/* Danh sách lựa chọn đáp án */}
            <div className="space-y-2 pt-2">
              <Label className="text-xs font-semibold text-slate-600">
                Các phương án lựa chọn (Tích chọn để đánh dấu đáp án đúng):
              </Label>
              {q.options.map((opt, oIdx) => (
                <div key={oIdx} className="flex items-center gap-3">
                  <input
                    type={q.type === "single" ? "radio" : "checkbox"}
                    name={`correct-${qIdx}`}
                    aria-label={`Đáp án ${String.fromCharCode(65 + oIdx)} đúng của câu ${qIdx + 1}`}
                    checked={opt.isCorrect}
                    disabled={isLocked}
                    onChange={() => handleOptionCorrectToggle(qIdx, oIdx)}
                    className="w-4 h-4 text-green-600 focus:ring-green-500 cursor-pointer"
                  />
                  <Input
                    aria-label={`Nội dung đáp án ${String.fromCharCode(65 + oIdx)} của câu ${qIdx + 1}`}
                    value={opt.text}
                    disabled={isLocked}
                    onChange={(e) =>
                      handleOptionChange(qIdx, oIdx, e.target.value)
                    }
                    placeholder={`Đáp án ${String.fromCharCode(65 + oIdx)}...`}
                    className={`flex-1 text-sm ${opt.isCorrect ? "border-green-500 bg-green-50/30" : "border-slate-300"}`}
                  />
                  {q.options.length > 2 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={isLocked}
                      aria-label={`Xóa đáp án ${String.fromCharCode(65 + oIdx)} của câu ${qIdx + 1}`}
                      onClick={() => handleRemoveOption(qIdx, oIdx)}
                      className="text-slate-400 hover:text-red-500 h-8 w-8"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              ))}

              {q.options.length < 20 && (
                <button
                  type="button"
                  onClick={() => handleAddOption(qIdx)}
                  disabled={isLocked}
                  className="text-xs text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-1 mt-2"
                >
                  <Plus className="h-3 w-3" /> Thêm đáp án lựa chọn
                </button>
              )}
            </div>
          </div>
        ))}

        <Button
          variant="outline"
          onClick={handleAddQuestion}
          disabled={isLocked}
          className="w-full py-4 border-dashed border-2 border-slate-300 hover:border-blue-400 text-blue-600 font-semibold"
        >
          <Plus className="h-4 w-4 mr-2" /> Thêm câu hỏi trắc nghiệm
        </Button>
      </div>
    </div>
  );
}
