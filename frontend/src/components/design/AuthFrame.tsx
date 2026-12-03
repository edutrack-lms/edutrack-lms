import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Brand } from "./Brand";
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="auth-page">
      <aside className="auth-visual">
        <img
          src="/images/learning/study.jpg"
          alt="Không gian tự học trực tuyến với laptop và sổ ghi chép"
          width="1000"
          height="1400"
        />
        <Brand />
        <div className="auth-visual-copy glass-dark">
          <p className="eyebrow">MỖI NGÀY, MỘT BƯỚC TIẾN</p>
          <h2>
            Điều bạn học hôm nay.
            <br />
            Mở lối cho ngày mai.
          </h2>
          <p>
            Một không gian để học tập trung, kiểm tra kiến thức và nhìn lại hành
            trình của bạn.
          </p>
        </div>
      </aside>
      <main id="main-content" className="auth-form-wrap">
        <Link to="/" className="auth-back">
          <ArrowLeft size={17} aria-hidden="true" />
          Trở về trang chủ
        </Link>
        <div className="auth-mobile-brand">
          <Brand />
        </div>
        {children}
      </main>
    </div>
  );
}
