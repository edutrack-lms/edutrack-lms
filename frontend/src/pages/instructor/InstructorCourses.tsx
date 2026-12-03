import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { CourseCover } from "@/components/CourseCover";
import { coursePhotograph } from "@/lib/coursePhotos";
import type { CourseSummary } from "@/components/design/CourseCard";
import { Button } from "@/components/ui/button";

export function InstructorCourses() {
  const user = useAuthStore((state) => state.user);
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      try {
        const page = async (number: number) => {
          const { data } = await api.get("/courses", {
            params: { page: number, limit: 100 },
            signal: controller.signal,
          });
          return Array.isArray(data)
            ? { items: data, total: data.length }
            : data;
        };
        const first = await page(1);
        const more = await Promise.all(
          Array.from(
            { length: Math.max(0, Math.ceil(first.total / 100) - 1) },
            (_, index) => page(index + 2),
          ),
        );
        if (controller.signal.aborted) return;
        setCourses(
          [...first.items, ...more.flatMap((result) => result.items)].filter(
            (course) => course.instructorId === user?.id,
          ),
        );
        setState("ready");
      } catch {
        if (!controller.signal.aborted) setState("error");
      }
    }
    void read();
    return () => controller.abort();
  }, [user?.id, revision]);
  return (
    <section className="teaching-courses">
      <p className="eyebrow">NỘI DUNG BẠN ĐANG GIẢNG DẠY</p>
      <h1>Khóa học của bạn.</h1>
      <p className="section-description">
        Các khóa học đã xuất bản thuộc quyền sở hữu của bạn. Xem nội dung hoặc
        mở khu vực biên soạn quiz của khóa học.
      </p>
      {state === "loading" ? (
        <p role="status" className="glass empty-panel">
          Đang tải khóa học...
        </p>
      ) : state === "error" ? (
        <div role="alert" className="glass empty-panel">
          <p>Chưa tải được khóa học.</p>
          <Button
            onClick={() => {
              setState("loading");
              setRevision((value) => value + 1);
            }}
          >
            Thử lại
          </Button>
        </div>
      ) : !courses.length ? (
        <p className="glass empty-panel">
          Bạn chưa có khóa học đã xuất bản trong danh mục này.
        </p>
      ) : (
        <div className="teaching-list">
          {courses.map((course) => (
            <article key={course.id} className="glass">
              <div className="teaching-photo">
                <CourseCover
                  title={course.title}
                  category={course.category}
                  image={
                    course.image ||
                    coursePhotograph(course.title, course.category)
                  }
                />
              </div>
              <div>
                <span className="course-category">
                  {course.category || "Khóa học trực tuyến"}
                </span>
                <h2>{course.title}</h2>
                <p>{course.description}</p>
                <div className="teaching-actions">
                  <Link to={`/courses/${course.id}`} className="text-link">
                    Xem khóa học <ArrowUpRight size={16} aria-hidden="true" />
                  </Link>
                  <Link
                    to={`/instructor/courses/${course.id}/edit`}
                    className="action action-small"
                  >
                    Biên soạn quiz <ArrowUpRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
