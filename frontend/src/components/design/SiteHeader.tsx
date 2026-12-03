import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Menu, X, ArrowUpRight, LogOut } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { useAuthActions } from "@/hooks/useAuthActions";
import { Brand } from "./Brand";

export function SiteHeader() {
  const { user } = useAuthStore();
  const { handleLogout } = useAuthActions();
  const location = useLocation();
  const [expandedPath, setExpandedPath] = useState<string | null>(null);
  const routeKey = `${location.pathname}${location.search}`;
  const open = expandedPath === routeKey;
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = header.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const row = element.querySelector(".header-row") || element;
    const update = () =>
      document.documentElement.style.setProperty(
        "--header-height",
        `${row.getBoundingClientRect().height}px`,
      );
    update();
    const observer = new ResizeObserver(update);
    observer.observe(row);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <a href="#main-content" className="skip-link">
        Đến nội dung chính
      </a>
      <header
        ref={header}
        className={`site-header glass ${location.pathname === "/" ? "site-header-home" : ""}`}
      >
        <div className="header-row">
          <Brand />
          <nav className="desktop-nav" aria-label="Điều hướng chính">
            <NavLink to="/" end>
              Trang chủ
            </NavLink>
            <NavLink to="/courses">Khóa học</NavLink>
            <a href="/#how-it-works">Cách học</a>
            {user && (
              <NavLink to={`/${user.role}/dashboard`}>
                {user.role === "student"
                  ? "Khóa học của tôi"
                  : "Thống kê khóa học"}
              </NavLink>
            )}
          </nav>
          <div className="header-account">
            {user ? (
              <>
                <span className="account-name" title={user.name}>
                  <span className="account-initial">
                    {user.name?.slice(0, 1)}
                  </span>
                  {user.name}
                </span>
                <button
                  className="header-logout"
                  aria-label="Đăng xuất"
                  onClick={handleLogout}
                >
                  <LogOut size={16} aria-hidden="true" />
                  <span>Đăng xuất</span>
                </button>
              </>
            ) : (
              <>
                <Link className="header-login" to="/login">
                  Đăng nhập
                </Link>
                <Link to="/register" className="action action-small">
                  Bắt đầu học <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </>
            )}
          </div>
          <button
            className="mobile-menu-toggle"
            aria-label={open ? "Đóng menu điều hướng" : "Mở menu điều hướng"}
            aria-expanded={open}
            aria-controls="mobile-navigation"
            onClick={() => setExpandedPath(open ? null : routeKey)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
        {open && (
          <nav
            id="mobile-navigation"
            className="mobile-navigation"
            aria-label="Điều hướng trên điện thoại"
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setExpandedPath(null);
                header.current
                  ?.querySelector<HTMLButtonElement>(".mobile-menu-toggle")
                  ?.focus();
              }
            }}
          >
            <NavLink to="/" end>
              Trang chủ
            </NavLink>
            <NavLink to="/courses">Khám phá khóa học</NavLink>
            <a href="/#how-it-works" onClick={() => setExpandedPath(null)}>
              Cách EduTrack hoạt động
            </a>
            {user ? (
              <>
                <NavLink to={`/${user.role}/dashboard`}>
                  {user.role === "student"
                    ? "Khóa học của tôi"
                    : "Thống kê khóa học"}
                </NavLink>
                <p>{user.name}</p>
                <button onClick={handleLogout}>Đăng xuất</button>
              </>
            ) : (
              <>
                <Link to="/login">Đăng nhập</Link>
                <Link to="/register">Tạo tài khoản</Link>
              </>
            )}
          </nav>
        )}
      </header>
    </>
  );
}
