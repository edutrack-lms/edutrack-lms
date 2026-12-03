import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUpRight, Check, Play, BookOpen } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { CourseCard } from "@/components/design/CourseCard";
import type { CourseSummary } from "@/components/design/CourseCard";

export function Home() {
  const user = useAuthStore((state) => state.user);
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  useEffect(() => {
    const controller = new AbortController();
    api
      .get("/courses", {
        params: { page: 1, limit: 6 },
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setCourses(Array.isArray(data) ? data : data.items || []);
        setTotal(Array.isArray(data) ? data.length : (data.total ?? null));
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => controller.abort();
  }, []);
  const dashboard = user ? `/${user.role}/dashboard` : "/register";
  return (
    <>
      <section className="landing-hero" aria-labelledby="hero-title">
        <img
          className="hero-photo"
          src="/images/learning/hero.jpg"
          alt="Người học sử dụng máy tính trong thư viện"
          fetchPriority="high"
          width="1600"
          height="1067"
        />
        <div className="hero-shade" />
        <div className="page-width hero-layout">
          <div className="hero-copy glass-dark">
            <p className="eyebrow">KHÔNG GIAN CHO VIỆC HỌC CỦA BẠN</p>
            <h1 id="hero-title">
              Học một điều mới.
              <br />
              Nhìn thấy <em>mình tiến bộ.</em>
            </h1>
            <p>
              Video bài học, quiz kiểm tra kiến thức và một hành trình có dấu
              mốc. Bắt đầu từ điều bạn muốn hiểu, tiếp tục theo nhịp của riêng
              mình.
            </p>
            <div className="hero-actions">
              <Link to="/courses" className="action action-light">
                Khám phá khóa học <ArrowUpRight size={18} aria-hidden="true" />
              </Link>
              <a href="#how-it-works" className="hero-text-link">
                <Play size={15} aria-hidden="true" /> Cách EduTrack hoạt động
              </a>
            </div>
            <div className="hero-assurances">
              <span>
                <Check size={15} aria-hidden="true" /> Tiếp tục từ nơi đã dừng
              </span>
              <span>
                <Check size={15} aria-hidden="true" /> Theo dõi từng bước tiến
              </span>
            </div>
          </div>
          <aside className="hero-path glass">
            <span className="eyebrow">BẮT ĐẦU TỪ HÔM NAY</span>
            <h2>
              Một kỹ năng mới.
              <br />
              Một hướng đi rộng hơn.
            </h2>
            {courses.length > 0 ? (
              courses.slice(0, 2).map((course) => (
                <Link key={course.id} to={`/courses/${course.id}`}>
                  <span>
                    {course.title}
                    <small>{course.category || "Khóa học trực tuyến"}</small>
                  </span>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </Link>
              ))
            ) : (
              <Link to="/courses">
                <span>
                  Tìm khóa học đầu tiên<small>Khám phá thư viện EduTrack</small>
                </span>
                <ArrowUpRight size={18} aria-hidden="true" />
              </Link>
            )}
            <p>
              Học từng bài. Kiểm tra kiến thức.
              <br />
              Lưu lại hành trình của bạn.
            </p>
          </aside>
        </div>
        <div className="page-width hero-bottom">
          <span>HỌC TẬP CÓ ĐỊNH HƯỚNG</span>
          <a href="#discover">
            Tìm điều bạn muốn học <ArrowDown size={16} aria-hidden="true" />
          </a>
        </div>
      </section>
      <div className="page-width learning-principles">
        <div>
          <strong>{total === null ? "—" : total}</strong>
          <span>khóa học trong thư viện hiện tại</span>
        </div>
        <div>
          <strong>Video</strong>
          <span>Xem, tạm dừng và tiếp tục</span>
        </div>
        <div>
          <strong>Quiz</strong>
          <span>Kiểm tra điều bạn đã hiểu</span>
        </div>
        <div>
          <strong>Tiến độ</strong>
          <span>Nhìn lại từng bài đã hoàn thành</span>
        </div>
      </div>
      <section id="fields" className="page-width section-space">
        <div className="section-heading">
          <div>
            <p className="eyebrow">TÌM ĐIỂM BẮT ĐẦU</p>
            <h2>
              Bạn muốn hiểu thêm
              <br />
              điều gì hôm nay?
            </h2>
          </div>
          <p>
            Từ dòng code đầu tiên đến cách tổ chức dữ liệu và thiết kế trải
            nghiệm. Chọn lĩnh vực phù hợp với bước tiếp theo của bạn.
          </p>
        </div>
        <div className="field-grid">
          {[
            {
              title: "Lập trình & công nghệ",
              category: "Web Dev",
              photo: "web",
              description: "Xây nền tảng, tạo ứng dụng.",
            },
            {
              title: "Dữ liệu & tư duy phân tích",
              category: "AI",
              photo: "sql-project",
              description: "Hiểu dữ liệu, đặt câu hỏi tốt hơn.",
            },
            {
              title: "Thiết kế & trải nghiệm",
              category: "Design",
              photo: "html-project",
              description: "Biến ý tưởng thành giao diện.",
            },
          ].map((field) => (
            <Link
              className="field-card"
              key={field.category}
              to={`/courses?category=${encodeURIComponent(field.category)}`}
            >
              <img
                src={`/images/learning/${field.photo}.jpg`}
                alt=""
                loading="lazy"
                width="800"
                height="600"
              />
              <div className="glass">
                <span>
                  <h3>{field.title}</h3>
                  <p>{field.description}</p>
                </span>
                <ArrowUpRight aria-hidden="true" />
              </div>
            </Link>
          ))}
        </div>
      </section>
      <section id="discover" className="discovery-section">
        <div className="page-width section-space">
          <div className="section-heading">
            <div>
              <p className="eyebrow">THƯ VIỆN EDUTRACK</p>
              <h2>
                Kiến thức bạn cần.
                <br />
                Bắt đầu theo cách của bạn.
              </h2>
            </div>
            <Link to="/courses" className="text-link">
              Xem toàn bộ khóa học <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          </div>
          {status === "loading" ? (
            <p role="status" className="glass empty-panel">
              Đang mở thư viện khóa học...
            </p>
          ) : status === "error" ? (
            <div role="alert" className="glass empty-panel">
              <p>Chưa tải được thư viện lúc này.</p>
              <Link to="/courses" className="text-link">
                Mở danh mục và thử lại <ArrowUpRight size={16} />
              </Link>
            </div>
          ) : courses.length ? (
            <div className="course-grid">
              {courses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          ) : (
            <p className="glass empty-panel">
              Thư viện đang được chuẩn bị. Hãy quay lại để khám phá nội dung
              mới.
            </p>
          )}
        </div>
      </section>
      <section
        id="how-it-works"
        className="page-width section-space experience-layout"
      >
        <div className="experience-photo">
          <img
            src="/images/learning/study.jpg"
            alt="Người học ghi chép trong khi học trực tuyến trên laptop"
            loading="lazy"
            width="900"
            height="1100"
          />
          <div className="glass">
            <BookOpen aria-hidden="true" />
            <p>
              Mỗi bài học là một bước tiến.
              <small>Không cần vội. Cần một cách học rõ ràng.</small>
            </p>
          </div>
        </div>
        <div className="experience-copy">
          <p className="eyebrow">TỪ KIẾN THỨC ĐẾN THỰC HÀNH</p>
          <h2>
            Hiểu điều đang học.
            <br />
            Nhìn lại điều đã làm.
          </h2>
          <p className="section-description">
            Một không gian để tập trung học, kiểm tra kiến thức và tiếp tục hành
            trình của chính mình.
          </p>
          {[
            [
              "01",
              "Chọn điều bạn muốn học",
              "Xem mô tả và nội dung khóa học trước khi ghi danh.",
            ],
            [
              "02",
              "Học theo nhịp của bạn",
              "Xem video, lưu vị trí và quay lại bài học khi cần.",
            ],
            [
              "03",
              "Kiểm tra và theo dõi tiến bộ",
              "Làm quiz, xem kết quả và theo dõi các bài bắt buộc đã hoàn thành.",
            ],
          ].map(([n, title, description]) => (
            <div className="learning-step" key={n}>
              <span>{n}</span>
              <div>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
            </div>
          ))}
          <Link to={dashboard} className="action">
            {user ? "Trở lại không gian của bạn" : "Tạo tài khoản học tập"}{" "}
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <section className="insight-section">
        <div className="page-width insight-layout">
          <div>
            <p className="eyebrow">MỘT HÀNH TRÌNH CÓ DẤU MỐC</p>
            <h2>
              Biết mình đang ở đâu.
              <br />
              Để biết nên đi tiếp thế nào.
            </h2>
            <p>
              Người học nhìn lại tiến độ và điểm quiz. Giảng viên theo dõi số
              liệu khóa học, phân tích video và cảnh báo theo các quy tắc rõ
              ràng.
            </p>
            <Link
              className="text-link"
              to={user ? `/${user.role}/dashboard` : "/login"}
            >
              Mở không gian của bạn{" "}
              <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          </div>
          <div className="insight-notes glass">
            <p className="eyebrow">THÔNG TIN CÓ Ý NGHĨA</p>
            <h3>Dữ liệu để hiểu việc học.</h3>
            <dl>
              <div>
                <dt>Tiến độ bài học</dt>
                <dd>Những bài bắt buộc đã hoàn thành.</dd>
              </div>
              <div>
                <dt>Kết quả quiz</dt>
                <dd>Lịch sử bài nộp và điểm được lưu.</dd>
              </div>
              <div>
                <dt>Góc nhìn giảng viên</dt>
                <dd>Số liệu khóa học trong đúng phạm vi được cấp quyền.</dd>
              </div>
            </dl>
            <p>
              Chỉ số cá nhân xuất hiện sau khi đăng nhập; không dùng số liệu
              minh họa thay cho dữ liệu của bạn.
            </p>
          </div>
        </div>
      </section>
      <section className="page-width section-space faq-layout">
        <div>
          <p className="eyebrow">TRƯỚC KHI BẮT ĐẦU</p>
          <h2>
            Một vài điều
            <br />
            bạn muốn biết.
          </h2>
          <p className="section-description">
            Một tài khoản, một chút thời gian và sự tò mò.
          </p>
        </div>
        <div className="faq-list">
          {[
            [
              "Tôi nên bắt đầu từ khóa nào?",
              "Xem mô tả và danh sách bài học, sau đó chọn lĩnh vực phù hợp với điều bạn đang muốn học. Bạn có thể khám phá nội dung giới thiệu trước khi ghi danh.",
            ],
            [
              "Tiến độ học có được lưu lại không?",
              "Khi học bằng tài khoản đã ghi danh, tiến độ video và kết quả quiz được lưu. Bạn có thể tiếp tục từ vị trí đã lưu và xem lại trong Khóa học của tôi.",
            ],
            [
              "Khi nào một khóa học được tính là hoàn thành?",
              "Bạn cần hoàn thành tất cả bài học bắt buộc hiện tại: bài video đạt ngưỡng vị trí 90%, bài quiz đạt từ 60% theo tỷ lệ trước làm tròn. Trạng thái toàn khóa hiển thị trong trang học.",
            ],
            [
              "Ai có thể xem dữ liệu học tập?",
              "Người học xem dữ liệu của mình; giảng viên xem khóa thuộc quyền sở hữu; quản trị viên xem trong phạm vi được hệ thống cho phép.",
            ],
          ].map(([question, answer]) => (
            <details key={question}>
              <summary>
                {question}
                <span aria-hidden="true">+</span>
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <section className="closing-section">
        <img
          src="/images/learning/library.jpg"
          alt="Không gian tự học với laptop và sách"
          loading="lazy"
          width="1400"
          height="800"
        />
        <div className="page-width">
          <div className="glass-dark">
            <p className="eyebrow">DÀNH THỜI GIAN CHO ĐIỀU BẠN MUỐN HỌC</p>
            <h2>
              Một điều mới hôm nay.
              <br />
              Một bước xa hơn ngày mai.
            </h2>
            <Link to="/courses" className="action action-light">
              Tìm khóa học đầu tiên{" "}
              <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
