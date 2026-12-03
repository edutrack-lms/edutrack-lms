import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import type {
  QuizDefinition,
  QuizAttempt,
  QuizResult,
  QuizAnswerInput,
} from "@/types/quiz";
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  RotateCcw,
  History,
  ArrowLeft,
  Award,
  Loader2,
  Lock,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface QuizPlayerProps {
  quizId: string;
  lessonTitle: string;
  canTrackProgress: boolean; // Chỉ học viên đã enroll mới có quyền submit
  onQuizCompleted?: (passed: boolean) => void;
}

type ViewMode = "intro" | "taking" | "result" | "history";

export function QuizPlayer({
  quizId,
  lessonTitle,
  canTrackProgress,
  onQuizCompleted,
}: QuizPlayerProps) {
  const [definition, setDefinition] = useState<QuizDefinition | null>(null);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [totalAttempts, setTotalAttempts] = useState<number>(0);
  const [currentAttempt, setCurrentAttempt] = useState<QuizAttempt | null>(
    null,
  );
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null);

  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<string, string[]>
  >({});
  const [mode, setMode] = useState<ViewMode>("intro");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Phân trang lịch sử thi
  const [historyPage, setHistoryPage] = useState(1);
  const historyLimit = 20;

  // 1. Tải thông tin đề Quiz và lịch sử làm bài (Tách biệt preview và history để tránh 403 cho author/admin - Điểm 7)
  const fetchQuizData = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    // Tải đề thi
    try {
      const defRes = await api.get(`/quizzes/${quizId}`);
      setDefinition(defRes.data);
    } catch (err: any) {
      console.error("Lỗi tải thông tin Quiz:", err);
      setErrorMessage(
        err.response?.data?.message ||
          "Không thể tải bài kiểm tra. Vui lòng thử lại sau.",
      );
      setIsLoading(false);
      return;
    }

    // Chỉ tải lịch sử attempts nếu người dùng là học viên có quyền theo dõi tiến độ
    if (canTrackProgress) {
      try {
        const attemptsRes = await api.get(`/quizzes/${quizId}/attempts`, {
          params: { page: historyPage, limit: historyLimit },
        });
        const attemptItems: QuizAttempt[] = attemptsRes.data?.items || [];
        setAttempts(attemptItems);
        setTotalAttempts(attemptsRes.data?.total ?? attemptItems.length);

        // Chỉ xác định active attempt từ trang 1 (nơi chứa attempt mới nhất)
        // Tuyệt đối không đặt currentAttempt = null khi chuyển sang trang lịch sử cũ (> 1)
        if (historyPage === 1) {
          const inProgress = attemptItems.find(
            (a) => a.status === "in_progress",
          );
          setCurrentAttempt(inProgress || null);
        }
      } catch (histErr: any) {
        // Bỏ qua lỗi history (ví dụ khi preview) mà không làm hỏng màn hình Quiz
        console.warn("Không thể tải lịch sử làm bài:", histErr);
      }
    }

    setIsLoading(false);
  }, [quizId, canTrackProgress, historyPage]);

  useEffect(() => {
    fetchQuizData();
  }, [fetchQuizData]);

  // 2. Bắt đầu làm bài / Tiếp tục attempt đang dang dở (Điểm 3: không xóa lựa chọn nếu là cùng attempt cũ)
  const handleStartAttempt = async () => {
    if (!canTrackProgress) {
      alert("Bạn cần đăng ký khóa học này để làm bài kiểm tra.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await api.post(`/quizzes/${quizId}/attempts`);
      const attempt: QuizAttempt = res.data;

      // Chỉ reset lựa chọn khi tạo attempt MỚI (status 201 hoặc ID khác attempt hiện tại)
      const isNewAttempt =
        res.status === 201 ||
        (currentAttempt && attempt.id !== currentAttempt.id);
      if (isNewAttempt) {
        setSelectedAnswers({});
      }

      setCurrentAttempt(attempt);
      setQuizResult(null);
      setMode("taking");
    } catch (err: any) {
      console.error("Lỗi khởi tạo lượt làm bài:", err);
      const code = err.response?.data?.code;
      if (code === "ATTEMPTS_EXHAUSTED" || err.response?.status === 403) {
        setErrorMessage("Bạn đã dùng hết số lượt làm bài cho phép.");
      } else {
        setErrorMessage(
          err.response?.data?.message ||
            "Không thể bắt đầu làm bài. Vui lòng thử lại.",
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // 3. Xử lý tích chọn đáp án (Điểm 2: xử lý 1 lần qua onChange; Điểm 4: khóa khi isSubmitting)
  const handleSelectOption = (
    questionId: string,
    optionId: string,
    type: "single" | "multiple",
  ) => {
    if (mode !== "taking" || isSubmitting) return;

    setSelectedAnswers((prev) => {
      const currentSelections = prev[questionId] || [];
      if (type === "single") {
        return {
          ...prev,
          [questionId]: [optionId],
        };
      } else {
        // multiple choice
        const exists = currentSelections.includes(optionId);
        const updated = exists
          ? currentSelections.filter((id) => id !== optionId)
          : [...currentSelections, optionId];
        return {
          ...prev,
          [questionId]: updated,
        };
      }
    });
  };

  // 4. Nộp bài (Điểm 4: khóa tương tác; Điểm 5: xử lý kết quả submit thành công độc lập với history)
  const handleSubmit = async () => {
    if (!currentAttempt || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    // Đóng băng snapshot bài đang nộp
    const answersPayload: QuizAnswerInput[] = Object.entries(
      selectedAnswers,
    ).map(([questionId, selectedOptionIds]) => ({
      questionId,
      selectedOptionIds,
    }));

    try {
      const res = await api.post(`/submissions/${currentAttempt.id}/submit`, {
        answers: answersPayload,
      });
      const result: QuizResult = res.data;

      // Cập nhật kết quả và chuyển sang view kết quả ngay lập tức
      setQuizResult(result);
      setMode("result");
      setCurrentAttempt(null);

      if (onQuizCompleted && typeof result.passed === "boolean") {
        onQuizCompleted(result.passed);
      }

      // Cập nhật lại lịch sử attempts trong try/catch riêng, không làm đứt đoạn luồng nộp bài (Điểm 5)
      try {
        const attemptsRes = await api.get(`/quizzes/${quizId}/attempts`, {
          params: { page: 1, limit: historyLimit },
        });
        const items = attemptsRes.data?.items || [];
        setAttempts(items);
        setTotalAttempts(attemptsRes.data?.total ?? items.length);
      } catch (histErr) {
        console.warn(
          "Không thể cập nhật lại danh sách lượt nộp bài sau khi submit:",
          histErr,
        );
      }
    } catch (err: any) {
      console.error("Lỗi nộp bài thi:", err);
      const code = err.response?.data?.code;
      if (code === "SUBMISSION_LOCKED" || err.response?.status === 409) {
        setErrorMessage(
          "Bài thi này đã nộp trước đó và không thể thay đổi đáp án.",
        );
      } else {
        setErrorMessage(
          err.response?.data?.message ||
            "Không thể nộp bài. Vui lòng kiểm tra lại kết nối mạng.",
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // 5. Xem chi tiết kết quả của một attempt trong lịch sử
  const handleViewHistoricalResult = async (submissionId: string) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await api.get(`/submissions/${submissionId}`);
      setQuizResult(res.data);
      setMode("result");
    } catch (err: any) {
      console.error("Lỗi xem lại bài thi:", err);
      setErrorMessage(
        err.response?.data?.message || "Không thể tải kết quả lượt thi này.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="w-full bg-white rounded-xl border border-slate-200 p-12 text-center">
        <Loader2 className="h-10 w-10 animate-spin text-blue-600 mx-auto mb-3" />
        <p className="text-gray-500 font-medium">Đang tải bài kiểm tra...</p>
      </div>
    );
  }

  if (errorMessage && !definition) {
    return (
      <div className="w-full bg-white rounded-xl border border-red-200 p-8 text-center">
        <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-3" />
        <p className="text-lg text-red-700 font-semibold mb-4">
          {errorMessage}
        </p>
        <Button variant="outline" onClick={fetchQuizData}>
          Thử lại
        </Button>
      </div>
    );
  }

  if (!definition) return null;

  // Đếm quota dựa trên totalAttempts từ API (Điểm 12: chính xác kể cả khi vượt quá 20 attempt)
  const submittedCount = currentAttempt
    ? Math.max(0, totalAttempts - 1)
    : totalAttempts;
  const canAttemptMore =
    totalAttempts < definition.maxAttempts || !!currentAttempt;
  const historyTotalPages = Math.max(
    1,
    Math.ceil(totalAttempts / historyLimit),
  );

  // ================= VIEW: INTRO (Màn hình giới thiệu Quiz) =================
  if (mode === "intro") {
    return (
      <div className="w-full bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <Award className="h-8 w-8 text-blue-600" />
          <h2 className="text-2xl font-bold text-gray-900">
            {definition.title || lessonTitle}
          </h2>
        </div>

        <p className="text-gray-600 mb-6">
          Vui lòng hoàn thành tất cả các câu hỏi dưới đây. Bài kiểm tra bao gồm
          cả câu hỏi trắc nghiệm một đáp án và nhiều đáp án.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-slate-50 rounded-lg border border-slate-200 mb-6">
          <div>
            <span className="text-xs text-gray-500 block uppercase font-semibold">
              Số câu hỏi
            </span>
            <span className="text-lg font-bold text-gray-800">
              {definition.questions?.length || 0} câu
            </span>
          </div>
          <div>
            <span className="text-xs text-gray-500 block uppercase font-semibold">
              Số lượt làm bài tối đa
            </span>
            <span className="text-lg font-bold text-gray-800">
              {definition.maxAttempts} lượt
            </span>
          </div>
          <div>
            <span className="text-xs text-gray-500 block uppercase font-semibold">
              Lượt đã hoàn thành
            </span>
            <span className="text-lg font-bold text-gray-800">
              {submittedCount} / {definition.maxAttempts}
            </span>
          </div>
        </div>

        {errorMessage && (
          <div className="p-3 mb-6 bg-red-50 border border-red-200 rounded-md text-red-700 text-sm">
            {errorMessage}
          </div>
        )}

        <div className="flex flex-wrap gap-4 items-center">
          {canTrackProgress ? (
            canAttemptMore ? (
              <Button
                data-testid="start-quiz-btn"
                onClick={handleStartAttempt}
                disabled={isSubmitting}
                className="bg-blue-600 hover:bg-blue-700 font-bold px-8 h-12 text-base shadow-sm"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Đang chuẩn
                    bị...
                  </>
                ) : currentAttempt ? (
                  "Tiếp tục làm bài thi"
                ) : (
                  "Bắt đầu làm bài"
                )}
              </Button>
            ) : (
              <div className="flex items-center gap-2 text-amber-700 bg-amber-50 px-4 py-2.5 rounded-lg border border-amber-200 font-medium">
                <Lock className="h-5 w-5" />
                Bạn đã sử dụng hết {definition.maxAttempts} lượt làm bài cho
                phép.
              </div>
            )
          ) : (
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-md text-blue-800 text-sm font-medium">
              Chế độ xem trước đề thi dành cho Giảng viên / Quản trị viên.
            </div>
          )}

          {canTrackProgress && attempts.length > 0 && (
            <Button
              variant="outline"
              onClick={() => setMode("history")}
              className="flex items-center gap-2 h-12 px-6 font-semibold"
            >
              <History className="h-5 w-5 text-gray-600" />
              Lịch sử làm bài ({totalAttempts})
            </Button>
          )}
        </div>
      </div>
    );
  }

  // ================= VIEW: HISTORY (Lịch sử các lần làm) =================
  if (mode === "history") {
    return (
      <div className="w-full bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between mb-6 pb-4 border-b">
          <div className="flex items-center gap-3">
            <Button
              aria-label="Quay lại phần giới thiệu quiz"
              variant="ghost"
              size="icon"
              onClick={() => setMode("intro")}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h2 className="text-2xl font-bold text-gray-900">
              Lịch sử làm bài: {definition.title}
            </h2>
          </div>
          <Button variant="outline" onClick={() => setMode("intro")}>
            Quay lại
          </Button>
        </div>

        {attempts.length === 0 ? (
          <p className="text-gray-500 italic py-8 text-center">
            Bạn chưa có lượt làm bài nào.
          </p>
        ) : (
          <div
            role="region"
            aria-label="Lịch sử bài làm quiz"
            tabIndex={0}
            className="quiz-history-table overflow-x-auto"
          >
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b bg-slate-50 text-xs text-gray-600 uppercase font-semibold">
                  <th className="py-3 px-4">Lượt #</th>
                  <th className="py-3 px-4">Thời gian nộp</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4">Điểm số</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y text-sm">
                {attempts.map((attempt) => (
                  <tr key={attempt.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-bold text-gray-800">
                      Lần {attempt.attemptNo}
                    </td>
                    <td className="py-3 px-4 text-gray-600">
                      {attempt.submittedAt
                        ? new Date(attempt.submittedAt).toLocaleString("vi-VN")
                        : "Chưa hoàn tất"}
                    </td>
                    <td className="py-3 px-4">
                      {attempt.status === "in_progress" ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800">
                          Đang làm
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800">
                          Đã nộp bài
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-bold text-gray-900">
                      {attempt.score !== null ? `${attempt.score} / 100` : "-"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {attempt.status === "submitted" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleViewHistoricalResult(attempt.id)}
                          className="font-medium"
                        >
                          Xem chi tiết
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => {
                            setCurrentAttempt(attempt);
                            setMode("taking"); // Giữ nguyên selectedAnswers của attempt hiện tại (Điểm 3)
                          }}
                          className="bg-blue-600 hover:bg-blue-700 font-medium"
                        >
                          Tiếp tục
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Phân trang lịch sử khi vượt quá 20 attempt (Điểm 12) */}
            {historyTotalPages > 1 && (
              <div className="flex items-center justify-between pt-4 border-t mt-4">
                <span className="text-xs text-gray-500 font-medium">
                  Trang {historyPage} / {historyTotalPages} (Tổng{" "}
                  {totalAttempts} lượt)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    aria-label="Trang lịch sử trước"
                    disabled={historyPage <= 1}
                    onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    aria-label="Trang lịch sử sau"
                    disabled={historyPage >= historyTotalPages}
                    onClick={() =>
                      setHistoryPage((p) => Math.min(historyTotalPages, p + 1))
                    }
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ================= VIEW: RESULT (Kết quả bài nộp) =================
  if (mode === "result" && quizResult) {
    const isPassed = quizResult.passed === true;
    const displayQuestions = quizResult.questions || definition.questions;

    return (
      <div
        data-testid="quiz-result-container"
        className="quiz-result w-full bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-sm"
      >
        {/* Header Kết quả */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 border-b mb-6 gap-4">
          <div>
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-1">
              KẾT QUẢ BÀI KIỂM TRA (LƯỢT {quizResult.attemptNo})
            </span>
            <h2 className="text-2xl font-bold text-gray-900">
              {definition.title}
            </h2>
          </div>
          <div className="quiz-result-actions flex items-center gap-3">
            <Button
              data-testid="quiz-history-btn"
              variant="outline"
              onClick={() => setMode("history")}
            >
              <History className="h-4 w-4 mr-2" /> Xem các lượt khác
            </Button>
            {canAttemptMore && (
              <Button
                data-testid="retry-quiz-btn"
                onClick={handleStartAttempt}
                className="bg-blue-600 hover:bg-blue-700 font-bold"
              >
                <RotateCcw className="h-4 w-4 mr-2" /> Làm lại bài thi
              </Button>
            )}
          </div>
        </div>

        {/* Điểm số & Đạt / Chưa đạt */}
        <div
          className={`quiz-result-summary p-6 rounded-xl border mb-8 flex flex-col sm:flex-row items-center justify-between gap-6 ${
            isPassed
              ? "bg-green-50 border-green-200"
              : "bg-red-50 border-red-200"
          }`}
        >
          <div className="flex items-center gap-4">
            {isPassed ? (
              <CheckCircle2 className="h-14 w-14 text-green-600 flex-shrink-0" />
            ) : (
              <XCircle className="h-14 w-14 text-red-600 flex-shrink-0" />
            )}
            <div>
              <div className="flex items-center gap-3 mb-1">
                <span
                  data-testid="quiz-result-status"
                  className={`px-3 py-1 rounded-full text-sm font-extrabold uppercase ${
                    isPassed
                      ? "bg-green-600 text-white"
                      : "bg-red-600 text-white"
                  }`}
                >
                  {isPassed ? "ĐẠT (PASSED)" : "CHƯA ĐẠT (FAILED)"}
                </span>
                <span className="text-sm text-gray-500">
                  {quizResult.submittedAt
                    ? new Date(quizResult.submittedAt).toLocaleString("vi-VN")
                    : ""}
                </span>
              </div>
              <p className="text-gray-700 text-sm">
                {isPassed
                  ? "Chúc mừng! Bạn đã hoàn thành xuất sắc bài kiểm tra và vượt qua ngưỡng yêu cầu."
                  : "Rất tiếc, bạn chưa đạt mức yêu cầu (tối thiểu 60%). Bạn có thể xem lại bài học và làm lại nếu còn lượt."}
              </p>
            </div>
          </div>

          <div className="text-center sm:text-right flex-shrink-0 bg-white/80 px-6 py-4 rounded-xl border border-slate-200">
            <span className="text-xs text-gray-500 uppercase font-semibold block">
              Điểm số
            </span>
            <span
              data-testid="quiz-result-score"
              className={`text-4xl font-extrabold ${isPassed ? "text-green-700" : "text-red-600"}`}
            >
              {quizResult.score !== null ? quizResult.score : 0}
            </span>
            <span className="text-gray-400 font-bold text-lg"> / 100</span>
          </div>
        </div>

        {/* Thông báo công khai đáp án */}
        {!quizResult.answersRevealed && (
          <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-3 text-amber-800 text-sm">
            <AlertCircle className="h-5 w-5 text-amber-600 flex-shrink-0" />
            <span>
              Đáp án chi tiết sẽ được mở khi bạn <strong>ĐẠT</strong> bài thi
              này, hoặc khi bạn đã sử dụng <strong>HẾT SỐ LƯỢT</strong> cho
              phép.
            </span>
          </div>
        )}

        {/* Danh sách câu hỏi và bài làm đã nộp (Khóa không cho sửa - BR-03) */}
        <div className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 uppercase">
            Chi tiết bài thi đã nộp:
          </h3>
          {displayQuestions?.map((q, idx) => {
            const answerRes = quizResult.answers?.find(
              (a) => a.questionId === q.id,
            );
            const userSelectedIds =
              answerRes?.selectedOptionIds || selectedAnswers[q.id] || [];

            return (
              <div
                key={q.id}
                className="p-5 border border-slate-200 rounded-xl bg-white shadow-xs"
              >
                <div className="quiz-question-heading flex items-start justify-between gap-4 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-blue-800">
                      Câu {idx + 1}:
                    </span>
                    <span className="font-semibold text-gray-900">
                      {q.text}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-xs font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      {q.type === "single" ? "Một đáp án" : "Nhiều đáp án"}
                    </span>
                    {quizResult.answersRevealed &&
                      answerRes &&
                      typeof answerRes.awardedPoints === "number" && (
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded ${
                            answerRes.awardedPoints > 0
                              ? "bg-green-100 text-green-800"
                              : "bg-red-100 text-red-800"
                          }`}
                        >
                          +{answerRes.awardedPoints} / {q.points} điểm
                        </span>
                      )}
                  </div>
                </div>

                <div className="space-y-2 mt-4">
                  {q.options?.map((opt) => {
                    const isSelected = userSelectedIds.includes(opt.id);
                    const isCorrect = opt.isCorrect === true;

                    let containerStyle = "border-slate-200 bg-white";
                    if (quizResult.answersRevealed) {
                      if (isCorrect) {
                        containerStyle = "border-green-500 bg-green-50/70";
                      } else if (isSelected && !isCorrect) {
                        containerStyle = "border-red-400 bg-red-50/70";
                      }
                    } else if (isSelected) {
                      containerStyle = "border-blue-400 bg-blue-50/60";
                    }

                    return (
                      <div
                        key={opt.id}
                        className={`flex items-center justify-between p-3.5 rounded-lg border text-sm transition-all ${containerStyle}`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type={q.type === "single" ? "radio" : "checkbox"}
                            name={`result-q-${q.id}`}
                            checked={isSelected}
                            disabled
                            readOnly
                            className="w-4 h-4 text-blue-600 cursor-not-allowed"
                          />
                          <span
                            className={`font-medium ${
                              quizResult.answersRevealed && isCorrect
                                ? "text-green-900 font-bold"
                                : "text-gray-800"
                            }`}
                          >
                            {opt.text}
                          </span>
                        </div>

                        {quizResult.answersRevealed && (
                          <div className="flex items-center gap-2">
                            {isCorrect && (
                              <span className="text-xs font-bold text-green-700 flex items-center gap-1">
                                <CheckCircle2 className="h-4 w-4 text-green-600" />{" "}
                                Đáp án đúng
                              </span>
                            )}
                            {isSelected && !isCorrect && (
                              <span className="text-xs font-semibold text-red-600 flex items-center gap-1">
                                <XCircle className="h-4 w-4 text-red-500" /> Bạn
                                đã chọn
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ================= VIEW: TAKING (Đang làm bài thi) =================
  return (
    <div className="quiz-taking w-full bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-sm">
      {/* Header làm bài */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-4 border-b mb-6 gap-3">
        <div>
          <span className="text-xs font-bold text-blue-600 uppercase tracking-wider block mb-1">
            ĐANG LÀM BÀI THI (LƯỢT {currentAttempt?.attemptNo || 1} /{" "}
            {definition.maxAttempts})
          </span>
          <h2 className="text-2xl font-bold text-gray-900">
            {definition.title}
          </h2>
        </div>
        <div className="text-xs text-gray-500 bg-slate-100 px-3 py-1.5 rounded-full font-medium">
          Không giới hạn thời gian làm bài
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 mb-6 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Danh sách câu hỏi */}
      <div className="space-y-8 mb-8">
        {definition.questions?.map((q, idx) => {
          const selected = selectedAnswers[q.id] || [];

          return (
            <div
              key={q.id}
              className="p-5 border border-slate-200 rounded-xl bg-white shadow-xs"
            >
              <div className="quiz-question-heading flex items-start justify-between gap-4 mb-3">
                <div className="flex items-start gap-2">
                  <span className="font-bold text-blue-700 text-base">
                    Câu {idx + 1}:
                  </span>
                  <div>
                    <span className="font-semibold text-gray-900 text-base">
                      {q.text}
                    </span>
                    <span className="text-xs text-gray-500 block mt-1">
                      {q.type === "single"
                        ? "(Chọn 1 đáp án)"
                        : "(Chọn tất cả các đáp án đúng)"}
                    </span>
                  </div>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded bg-blue-50 text-blue-700 whitespace-nowrap">
                  {q.points} điểm
                </span>
              </div>

              {/* Danh sách options (Điểm 2: Xử lý qua input onChange, bỏ onClick trên label; Điểm 4: disable khi isSubmitting) */}
              <div className="space-y-2.5 mt-4">
                {q.options?.map((opt) => {
                  const isChecked = selected.includes(opt.id);

                  return (
                    <label
                      key={opt.id}
                      className={`flex items-center gap-3 p-3.5 rounded-lg border text-sm cursor-pointer transition-all ${
                        isSubmitting ? "opacity-60 cursor-not-allowed" : ""
                      } ${
                        isChecked
                          ? "border-blue-600 bg-blue-50/70 shadow-xs"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type={q.type === "single" ? "radio" : "checkbox"}
                        name={`question-${q.id}`}
                        checked={isChecked}
                        disabled={isSubmitting}
                        onChange={() =>
                          handleSelectOption(q.id, opt.id, q.type)
                        }
                        className="w-4 h-4 text-blue-600 border-slate-300 focus:ring-blue-500"
                      />
                      <span
                        className={`font-medium ${isChecked ? "text-blue-900" : "text-gray-800"}`}
                      >
                        {opt.text}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Nút hành động */}
      <div className="quiz-taking-actions flex items-center justify-between pt-6 border-t">
        <Button
          variant="outline"
          onClick={() => {
            const shouldPause =
              typeof window !== "undefined" &&
              typeof window.confirm === "function"
                ? window.confirm(
                    "Bạn có chắc chắn muốn tạm dừng? Lượt làm bài này sẽ được lưu để bạn tiếp tục sau.",
                  )
                : true;
            if (shouldPause) {
              setMode("intro"); // Tạm dừng không xóa selectedAnswers (Điểm 3)
            }
          }}
          disabled={isSubmitting}
        >
          Tạm dừng & Quay lại
        </Button>

        <Button
          data-testid="submit-quiz-btn"
          onClick={handleSubmit}
          disabled={isSubmitting}
          className="bg-blue-600 hover:bg-blue-700 font-bold px-10 h-12 text-base shadow-md hover:shadow-lg"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Đang chấm
              điểm...
            </>
          ) : (
            "Nộp bài kiểm tra"
          )}
        </Button>
      </div>
    </div>
  );
}
