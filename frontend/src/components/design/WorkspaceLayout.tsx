import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  BookOpen,
  LayoutDashboard,
  ArrowUpRight,
  BarChart3,
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { SiteHeader } from "./SiteHeader";

export function WorkspaceLayout() {
  const user = useAuthStore((state) => state.user);
  const location = useLocation();
  const student = user?.role === "student";
  return (
    <div className="site-shell workspace-shell">
      <SiteHeader />
      <div className="page-width workspace-grid">
        <aside
          className="workspace-sidebar glass"
          aria-label="Không gian cá nhân"
        >
          <p className="eyebrow">
            {student
              ? "GÓC HỌC TẬP"
              : user?.role === "admin"
                ? "QUẢN TRỊ VIÊN"
                : "GÓC GIẢNG DẠY"}
          </p>
          <nav aria-label="Điều hướng không gian làm việc">
            <NavLink to={`/${user?.role}/dashboard`}>
              <LayoutDashboard size={18} aria-hidden="true" />
              {student ? "Khóa học của tôi" : "Thống kê khóa học"}
            </NavLink>
            <Link to="/courses">
              <BookOpen size={18} aria-hidden="true" />
              Khám phá khóa học
            </Link>
            {!student && location.pathname.endsWith("/dashboard") && (
              <a href="#workspace-risk">
                <BarChart3 size={18} aria-hidden="true" />
                Cảnh báo học viên
              </a>
            )}
            {user?.role === "instructor" && (
              <NavLink to="/instructor/courses">
                Khóa giảng dạy <ArrowUpRight size={16} aria-hidden="true" />
              </NavLink>
            )}
          </nav>
          <div className="sidebar-note">
            <img
              src="/images/learning/library.jpg"
              alt=""
              loading="lazy"
              width="400"
              height="300"
            />
            <p>
              {student
                ? "Dành thời gian cho điều bạn muốn hiểu."
                : "Một góc nhìn rõ hơn về hành trình học tập."}
            </p>
            <Link to="/">
              Trở về trang chủ <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </aside>
        <main id="main-content" className="workspace-main" tabIndex={-1}>
          <div className="workspace-welcome">
            <span className="eyebrow">
              {student
                ? "KHÔNG GIAN CỦA BẠN"
                : "DỮ LIỆU HỌC TẬP TRONG PHẠM VI CỦA BẠN"}
            </span>
            <span className="workspace-user">{user?.name}</span>
          </div>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
