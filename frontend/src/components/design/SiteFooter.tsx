import { Link } from "react-router-dom";
import { Brand } from "./Brand";
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="page-width footer-grid">
        <div>
          <Brand />
          <p>
            Học có định hướng.
            <br />
            Tiến bộ có thể nhìn thấy.
          </p>
          <small>Nền tảng học tập trực tuyến EduTrack LMS.</small>
        </div>
        <div>
          <h2>Khám phá</h2>
          <Link to="/courses">Thư viện khóa học</Link>
          <a href="/#fields">Lĩnh vực học tập</a>
          <a href="/#how-it-works">Cách học trên EduTrack</a>
        </div>
        <div>
          <h2>Không gian của bạn</h2>
          <Link to="/login">Đăng nhập</Link>
          <Link to="/register">Tạo tài khoản học tập</Link>
          <Link to="/student/dashboard">Khóa học của tôi</Link>
        </div>
      </div>
      <div className="page-width footer-bottom">
        <span>© {new Date().getFullYear()} EduTrack LMS</span>
        <span>Kiến thức nền tảng. Từng bước vững vàng.</span>
      </div>
    </footer>
  );
}
