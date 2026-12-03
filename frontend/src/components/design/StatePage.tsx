import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { SiteHeader } from "./SiteHeader";
export function StatePage({
  code = "404",
  title = "Trang bạn tìm chưa có ở đây.",
  description = "Đường dẫn có thể đã thay đổi. Bạn có thể trở về thư viện để tiếp tục khám phá.",
}: {
  code?: string;
  title?: string;
  description?: string;
}) {
  return (
    <div className="site-shell">
      <SiteHeader />
      <main id="main-content" className="state-page page-width">
        <div className="glass">
          <span className="eyebrow">EDUTRACK · {code}</span>
          <h1>{title}</h1>
          <p>{description}</p>
          <Link to="/courses" className="action">
            <ArrowLeft size={17} aria-hidden="true" />
            Trở về thư viện
          </Link>
        </div>
      </main>
    </div>
  );
}
