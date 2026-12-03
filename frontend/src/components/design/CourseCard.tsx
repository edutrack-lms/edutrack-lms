import { coursePhotograph } from "@/lib/coursePhotos";
import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { CourseCover } from "@/components/CourseCover";
export interface CourseSummary {
  id: string;
  title: string;
  description?: string;
  instructorId: string;
  category?: string;
  image?: string;
  status?: string;
}
export function CourseCard({ course }: { course: CourseSummary }) {
  return (
    <article className="course-card">
      <Link
        to={`/courses/${course.id}`}
        className="course-photo-link"
        tabIndex={-1}
        aria-hidden="true"
      >
        <CourseCover
          title={course.title}
          category={course.category}
          image={
            course.image || coursePhotograph(course.title, course.category)
          }
        />
      </Link>
      <div className="course-card-content">
        <span className="course-category">
          {course.category || "Khám phá kiến thức"}
        </span>
        <h3>
          <Link to={`/courses/${course.id}`}>{course.title}</Link>
        </h3>
        <p>
          {course.description ||
            "Khám phá nội dung, học theo từng bài và theo dõi tiến bộ của bạn."}
        </p>
        <div className="course-card-bottom">
          <span>Học theo nhịp của bạn</span>
          <Link
            to={`/courses/${course.id}`}
            className="course-detail-link"
            aria-label={`Xem chi tiết: ${course.title}`}
          >
            Xem chi tiết <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
