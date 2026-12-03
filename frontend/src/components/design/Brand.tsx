import { GraduationCap } from "lucide-react";
import { Link } from "react-router-dom";

export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="EduTrack — Trang chủ">
      <GraduationCap aria-hidden="true" strokeWidth={1.7} />
      <span>
        EduTrack<span className="brand-dot">.</span>
      </span>
    </Link>
  );
}
