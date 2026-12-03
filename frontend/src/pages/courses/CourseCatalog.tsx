import { useState, useEffect } from "react";
import {
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSearchParams } from "react-router-dom";
import { api } from "@/lib/api";
import { CourseCard } from "@/components/design/CourseCard";

interface CourseItem {
  id: string;
  title: string;
  description?: string;
  instructorId: string;
  category?: string;
  image?: string;
  status?: string;
}

export function CourseCatalog() {
  const [query] = useSearchParams();
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState(query.get("q") || "");
  const [selectedCategory, setSelectedCategory] = useState(
    query.get("category") || "All",
  );
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [retryTrigger, setRetryTrigger] = useState(0);
  const limit = 9;

  useEffect(() => {
    let isCurrent = true;
    setIsLoading(true);
    setErrorMessage(null);

    const params: Record<string, any> = { page, limit };
    if (selectedCategory !== "All") {
      params.category = selectedCategory;
    }

    api
      .get("/courses", { params })
      .then((res) => {
        if (!isCurrent) return;
        if (res.data?.items) {
          setCourses(res.data.items);
          setTotal(res.data.total || res.data.items.length);
        } else if (Array.isArray(res.data)) {
          setCourses(res.data);
          setTotal(res.data.length);
        }
      })
      .catch((err) => {
        if (!isCurrent) return;
        console.error("Lỗi tải danh mục khóa học:", err);
        setErrorMessage(
          "Không thể tải danh sách khóa học. Vui lòng thử lại sau.",
        );
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [page, selectedCategory, retryTrigger]);

  // Lọc tìm kiếm theo title
  const filteredCourses = courses.filter((course) => {
    const matchSearch = course.title
      .toLowerCase()
      .includes(searchTerm.toLowerCase());
    return matchSearch;
  });

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="catalog-page page-width">
      <header className="catalog-heading">
        <p className="eyebrow">THƯ VIỆN EDUTRACK</p>
        <h1>
          Khám phá điều bạn
          <br />
          <em>muốn hiểu thêm.</em>
        </h1>
        <p>
          Chọn một khóa học, bắt đầu từ nền tảng và tiến bộ theo nhịp của bạn.
        </p>
      </header>

      {/* 2. Thanh Công cụ (Toolbar) */}
      <div className="catalog-toolbar glass">
        <div className="flex-1 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
            <Input
              aria-label="Tìm khóa học trong trang hiện tại"
              placeholder="Nhập tên khóa học..."
              className="pl-10 text-base bg-gray-50 focus-visible:ring-blue-500"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
        <div className="relative min-w-[200px]">
          <select
            aria-label="Lọc theo lĩnh vực"
            className="w-full h-10 px-3 py-2 text-base border rounded-md bg-white text-gray-700 appearance-none focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setPage(1);
            }}
          >
            <option value="All">Tất cả danh mục</option>
            <option value="Web Dev">Web Development</option>
            <option value="AI">Trí tuệ nhân tạo (AI)</option>
            <option value="Mobile">Lập trình Mobile</option>
            <option value="Design">Thiết kế UI/UX</option>
          </select>
          <ChevronDown className="absolute right-3 top-3 h-4 w-4 text-gray-500 pointer-events-none" />
        </div>
      </div>

      <p className="catalog-result-note" aria-live="polite">
        {!isLoading && !errorMessage
          ? `${total} khóa học trong danh mục · Hiển thị ${filteredCourses.length} khóa trên trang ${page}`
          : "Đang cập nhật thư viện"}
        . Tìm kiếm tên áp dụng trong trang hiện tại.
      </p>
      {/* 3. Trạng thái Loading / Error */}
      {isLoading ? (
        <div className="py-24 text-center">
          <Loader2 className="h-10 w-10 animate-spin text-blue-600 mx-auto mb-3" />
          <p className="text-gray-500 font-medium">
            Đang tải danh sách khóa học...
          </p>
        </div>
      ) : errorMessage ? (
        <div className="py-20 text-center bg-red-50 rounded-xl border border-red-200 p-8">
          <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-3" />
          <p className="text-lg text-red-700 font-semibold">{errorMessage}</p>
          <Button
            variant="outline"
            className="mt-4 border-red-300 text-red-700 hover:bg-red-100"
            onClick={() => setRetryTrigger((prev) => prev + 1)}
          >
            Thử lại
          </Button>
        </div>
      ) : filteredCourses.length > 0 ? (
        /* 4. Lưới Khóa học (Course Grid) */
        <div className="course-grid">
          {filteredCourses.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </div>
      ) : (
        <div className="text-center py-20 bg-white rounded-xl border border-dashed border-gray-300">
          <BookOpen className="h-12 w-12 text-gray-400 mx-auto mb-3" />
          <p className="text-lg text-gray-500 font-medium">
            Không tìm thấy khóa học nào phù hợp.
          </p>
        </div>
      )}

      {/* 5. Phân trang (Pagination) */}
      {!isLoading && !errorMessage && totalPages > 1 && (
        <div className="flex justify-center items-center gap-2 mt-12">
          <Button
            variant="outline"
            size="icon"
            className="h-10 w-10 text-gray-500"
            aria-label="Trang khóa học trước"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-1 px-2 font-medium text-sm text-gray-600">
            Trang {page} / {totalPages}
          </div>
          <Button
            variant="outline"
            size="icon"
            className="h-10 w-10 text-gray-500"
            aria-label="Trang khóa học sau"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>
      )}
    </div>
  );
}
