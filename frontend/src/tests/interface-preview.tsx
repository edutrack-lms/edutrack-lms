// Dev-only visual QA. Never imported by App; the default production build does
// not include this HTML entry. Every API call terminates in this strict adapter.
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { initializePreviewAuth } from "@/tests/helpers/previewAuth";
import { QuizPlayer } from "@/components/quiz/QuizPlayer";
import { SiteHeader } from "@/components/design/SiteHeader";
import "@/index.css";

if (import.meta.env.DEV) {
  initializePreviewAuth();
  useAuthStore.setState({
    user: {
      id: "design-student",
      role: "student",
      name: "Học viên minh họa",
      email: "design@example.invalid",
    },
  });
  const questions = [
    [
      "Vai trò chính của HTML trong một trang web là gì?",
      [
        "Mô tả cấu trúc và ý nghĩa của nội dung",
        "Tạo cơ sở dữ liệu",
        "Mã hóa kết nối mạng",
        "Quản lý máy chủ",
      ],
    ],
    [
      "Bộ chọn CSS nào chọn mọi phần tử có class là card?",
      ["#card", ".card", "card()", "@card"],
    ],
    [
      "Điều nào đúng với biến được khai báo bằng const trong JavaScript?",
      [
        "Không thể gán lại biến sang một giá trị khác",
        "Mọi thuộc tính của object luôn bất biến",
        "Chỉ chứa được số nguyên",
        "Tự động trở thành biến toàn cục",
      ],
    ],
    [
      "Phương thức map() của mảng thường được dùng để làm gì?",
      [
        "Xóa toàn bộ phần tử",
        "Sắp xếp trực tiếp mảng gốc",
        "Tạo mảng mới bằng cách biến đổi từng phần tử",
        "Dừng vòng lặp ngay lập tức",
      ],
    ],
    [
      "event.preventDefault() có tác dụng gì?",
      [
        "Xóa phần tử HTML",
        "Ngăn hành vi mặc định của sự kiện khi có thể",
        "Tải lại trang ngay",
        "Dừng mọi đoạn JavaScript trên trang",
      ],
    ],
  ].map(([text, options], i) => ({
    id: `design-question-${i}`,
    text: text as string,
    type: "single",
    points: 1,
    options: (options as string[]).map((text, j) => ({
      id: `design-option-${i}-${j}`,
      text,
    })),
  }));
  const definition = {
    id: "design-quiz",
    title: "Tự đánh giá — Lập trình Web",
    status: "published",
    maxAttempts: 3,
    questions,
  };
  let submitted = false;
  api.defaults.adapter = async (config) => {
    let data: unknown;
    const url = config.url || "";
    if (url === "/quizzes/design-quiz" && config.method === "get")
      data = definition;
    else if (url === "/quizzes/design-quiz/attempts" && config.method === "get")
      data = {
        items: submitted
          ? [
              {
                id: "design-attempt",
                attemptNo: 1,
                status: "submitted",
                score: 60,
                passed: true,
              },
            ]
          : [],
        total: submitted ? 1 : 0,
      };
    else if (
      url === "/quizzes/design-quiz/attempts" &&
      config.method === "post"
    )
      data = {
        id: "design-attempt",
        quizId: "design-quiz",
        attemptNo: 1,
        status: "in_progress",
      };
    else if (url === "/submissions/design-attempt/submit") {
      submitted = true;
      data = {
        id: "design-attempt",
        attemptNo: 1,
        status: "submitted",
        score: 60,
        passed: true,
        answersRevealed: true,
        submittedAt: "2026-12-03T08:00:00.000Z",
        answers: [],
      };
    } else
      throw new Error(
        `Unmocked visual-preview request: ${config.method} ${url}`,
      );
    return { data, status: 200, statusText: "OK", headers: {}, config };
  };
  createRoot(document.getElementById("root")!).render(
    <BrowserRouter>
      <div className="site-shell">
        <SiteHeader />
        <main
          id="main-content"
          className="page-width"
          style={{ paddingBlock: 24, maxWidth: 1040 }}
        >
          <aside
            role="note"
            className="glass"
            style={{ padding: 20, marginBottom: 24, borderColor: "#c2a56a" }}
          >
            <strong>DỮ LIỆU MINH HỌA — KHÔNG GỌI API HOẶC DB THẬT</strong>
            <p>
              Chỉ kiểm bố cục và trạng thái của QuizPlayer thật. Kết quả 60/100
              ở trang này là fixture cố định, không chứng minh chấm điểm sản
              phẩm.
            </p>
            <a className="text-link" href="/">
              Trở về ứng dụng thật
            </a>
          </aside>
          <div className="course-main glass">
            <div className="quiz-stage">
              <QuizPlayer
                quizId="design-quiz"
                lessonTitle={definition.title}
                canTrackProgress
              />
            </div>
          </div>
        </main>
      </div>
    </BrowserRouter>,
  );
}
