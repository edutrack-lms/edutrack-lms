import { useState, useEffect } from "react"
import { Search, ChevronDown, ChevronLeft, ChevronRight, Loader2, AlertCircle, BookOpen } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Link } from "react-router-dom"
import { api } from "@/lib/api"

interface CourseItem {
  id: string
  title: string
  description?: string
  instructorId: string
  category?: string
  image?: string
  status?: string
}

export function CourseCatalog() {
  const [courses, setCourses] = useState<CourseItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("All")
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [retryTrigger, setRetryTrigger] = useState(0)
  const limit = 9

  useEffect(() => {
    let isCurrent = true
    setIsLoading(true)
    setErrorMessage(null)

    const params: Record<string, any> = { page, limit }
    if (selectedCategory !== "All") {
      params.category = selectedCategory
    }

    api.get('/courses', { params })
      .then((res) => {
        if (!isCurrent) return
        if (res.data?.items) {
          setCourses(res.data.items)
          setTotal(res.data.total || res.data.items.length)
        } else if (Array.isArray(res.data)) {
          setCourses(res.data)
          setTotal(res.data.length)
        }
      })
      .catch((err) => {
        if (!isCurrent) return
        console.error("Lỗi tải danh mục khóa học:", err)
        setErrorMessage("Không thể tải danh sách khóa học. Vui lòng thử lại sau.")
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false)
      })

    return () => {
      isCurrent = false
    }
  }, [page, selectedCategory, retryTrigger])

  // Lọc tìm kiếm theo title
  const filteredCourses = courses.filter((course) => {
    const matchSearch = course.title.toLowerCase().includes(searchTerm.toLowerCase())
    return matchSearch
  })

  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 max-w-7xl">
      
      {/* 1. Header Khám phá */}
      <div className="flex items-center gap-3 mb-8">
        <BookOpen className="h-8 w-8 shrink-0 text-blue-600" />
        <h1 className="min-w-0 break-words text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight uppercase">Khám Phá Khóa Học</h1>
      </div>

      {/* 2. Thanh Công cụ (Toolbar) */}
      <div className="bg-white p-4 rounded-xl shadow-sm border mb-8 flex flex-col sm:flex-row gap-4">
        <div className="flex-1 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
            <Input 
              placeholder="Nhập tên khóa học..." 
              className="pl-10 text-base bg-gray-50 focus-visible:ring-blue-500"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
        <div className="relative min-w-[200px]">
          <select 
            className="w-full h-10 px-3 py-2 text-base border rounded-md bg-white text-gray-700 appearance-none focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value)
              setPage(1)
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

      {/* 3. Trạng thái Loading / Error */}
      {isLoading ? (
        <div className="py-24 text-center">
          <Loader2 className="h-10 w-10 animate-spin text-blue-600 mx-auto mb-3" />
          <p className="text-gray-500 font-medium">Đang tải danh sách khóa học...</p>
        </div>
      ) : errorMessage ? (
        <div className="py-20 text-center bg-red-50 rounded-xl border border-red-200 p-8">
          <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-3" />
          <p className="text-lg text-red-700 font-semibold">{errorMessage}</p>
          <Button 
            variant="outline" 
            className="mt-4 border-red-300 text-red-700 hover:bg-red-100"
            onClick={() => setRetryTrigger(prev => prev + 1)}
          >
            Thử lại
          </Button>
        </div>
      ) : filteredCourses.length > 0 ? (
        /* 4. Lưới Khóa học (Course Grid) */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {filteredCourses.map((course) => (
            <Card key={course.id} className="overflow-hidden hover:shadow-lg transition-shadow border border-gray-100 flex flex-col bg-white">
              {/* Ảnh bìa */}
              <div className="aspect-video w-full overflow-hidden bg-slate-100 relative flex items-center justify-center">
                {course.image ? (
                  <img 
                    src={course.image} 
                    alt={course.title} 
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="text-gray-400 font-bold text-lg uppercase tracking-wider text-center p-4">
                    {course.title}
                  </div>
                )}
                {course.category && (
                  <div className="absolute top-3 left-3 bg-white/95 px-2.5 py-1 text-xs font-semibold rounded text-blue-700 shadow-sm">
                    {course.category}
                  </div>
                )}
              </div>
              
              <CardContent className="p-5 flex-1 flex flex-col">
                <h3 className="text-xl font-bold text-gray-900 mb-2 line-clamp-2">{course.title}</h3>
                <p className="text-sm text-gray-500 mb-4 line-clamp-3">
                  {course.description || "Chưa có mô tả cho khóa học này."}
                </p>
                <div className="mt-auto text-xs text-gray-400">
                  Mã giảng viên: <span className="font-mono text-gray-600">{course.instructorId?.slice(0, 8)}...</span>
                </div>
              </CardContent>

              <CardFooter className="p-5 pt-0 mt-auto">
                <Link to={`/courses/${course.id}`} className="w-full">
                  <Button className="w-full bg-blue-600 hover:bg-blue-700 font-semibold h-11 text-base shadow-sm">
                    Xem chi tiết
                  </Button>
                </Link>
              </CardFooter>
            </Card>
          ))}
        </div>
      ) : (
        <div className="text-center py-20 bg-white rounded-xl border border-dashed border-gray-300">
          <BookOpen className="h-12 w-12 text-gray-400 mx-auto mb-3" />
          <p className="text-lg text-gray-500 font-medium">Không tìm thấy khóa học nào phù hợp.</p>
        </div>
      )}

      {/* 5. Phân trang (Pagination) */}
      {!isLoading && !errorMessage && totalPages > 1 && (
        <div className="flex justify-center items-center gap-2 mt-12">
          <Button 
            variant="outline" 
            size="icon" 
            className="h-10 w-10 text-gray-500"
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
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>
      )}

    </div>
  )
}
