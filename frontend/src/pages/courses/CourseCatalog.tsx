import { useState } from "react"
import { Search, ChevronDown, ChevronLeft, ChevronRight, Star } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Link } from "react-router-dom"

// Ghi chú Mapping API Contract (Sprint 3):
// - instructor: Tên hiển thị (mock UI). Khi gọi API thật sẽ map theo `instructorId`.
// - image, rating, reviews: Các presentation fields để giả lập UI, cần thống nhất lại với Backend nếu API chưa hỗ trợ.
const MOCK_COURSES = [
  { id: "1", title: "React Mastery", instructor: "Quân", category: "Web Dev", rating: 4.8, reviews: 120, image: "https://placehold.co/600x400/e2e8f0/475569?text=React+Mastery" },
  { id: "2", title: "Python for AI", instructor: "Tú", category: "AI", rating: 4.9, reviews: 400, image: "https://placehold.co/600x400/e2e8f0/475569?text=Python+for+AI" },
  { id: "3", title: "UI/UX Design", instructor: "An", category: "Design", rating: 4.5, reviews: 50, image: "https://placehold.co/600x400/e2e8f0/475569?text=UI/UX+Design" },
  { id: "4", title: "Advanced Node.js", instructor: "Linh", category: "Web Dev", rating: 4.7, reviews: 230, image: "https://placehold.co/600x400/e2e8f0/475569?text=Node.js" },
  { id: "5", title: "Mobile Flutter App", instructor: "Tài", category: "Mobile", rating: 4.6, reviews: 85, image: "https://placehold.co/600x400/e2e8f0/475569?text=Flutter" },
  { id: "6", title: "Machine Learning 101", instructor: "Quân", category: "AI", rating: 4.9, reviews: 512, image: "https://placehold.co/600x400/e2e8f0/475569?text=Machine+Learning" },
]

export function CourseCatalog() {
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("All")

  // Logic lọc dữ liệu
  const filteredCourses = MOCK_COURSES.filter(course => {
    const matchSearch = course.title.toLowerCase().includes(searchTerm.toLowerCase())
    const matchCategory = selectedCategory === "All" || course.category === selectedCategory
    return matchSearch && matchCategory
  })

  // Render sao đánh giá
  const renderStars = (rating: number) => {
    return Array.from({ length: 5 }).map((_, i) => (
      <Star 
        key={i} 
        className={`h-4 w-4 ${i < Math.floor(rating) ? "text-yellow-400 fill-yellow-400" : "text-gray-300"}`} 
      />
    ))
  }

  return (
    <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 max-w-7xl">
      
      {/* 1. Header Khám phá */}
      <div className="flex items-center gap-3 mb-8">
        <Search className="h-8 w-8 text-blue-600" />
        <h1 className="text-3xl font-bold text-gray-900 tracking-tight uppercase">Tìm Kiếm Khóa Học</h1>
      </div>

      {/* 2. Thanh Công cụ (Toolbar) */}
      <div className="bg-white p-4 rounded-xl shadow-sm border mb-8 flex flex-col sm:flex-row gap-4">
        <div className="flex-1 flex gap-2">
          <Input 
            placeholder="Nhập tên khóa học..." 
            className="flex-1 text-base bg-gray-50 focus-visible:ring-blue-500"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <Button className="bg-blue-600 hover:bg-blue-700 px-8">Tìm</Button>
        </div>
        <div className="relative min-w-[200px]">
          <select 
            className="w-full h-10 px-3 py-2 text-base border rounded-md bg-white text-gray-700 appearance-none focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
          >
            <option value="All">Lọc theo danh mục: Tất cả</option>
            <option value="Web Dev">Web Dev</option>
            <option value="AI">AI</option>
            <option value="Mobile">Mobile</option>
            <option value="Design">Design</option>
          </select>
          <ChevronDown className="absolute right-3 top-3 h-4 w-4 text-gray-500 pointer-events-none" />
        </div>
      </div>

      {/* 3. Lưới Khóa học (Course Grid) */}
      {filteredCourses.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {filteredCourses.map((course) => (
            <Card key={course.id} className="overflow-hidden hover:shadow-lg transition-shadow border border-gray-100 flex flex-col bg-white">
              {/* Ảnh bìa */}
              <div className="aspect-video w-full overflow-hidden bg-gray-100 relative">
                <img 
                  src={course.image} 
                  alt={course.title} 
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
                <div className="absolute top-3 left-3 bg-white/90 px-2 py-1 text-xs font-semibold rounded text-blue-700 shadow-sm">
                  {course.category}
                </div>
              </div>
              
              <CardContent className="p-5 flex-1 flex flex-col">
                <h3 className="text-xl font-bold text-gray-900 mb-1 line-clamp-2">{course.title}</h3>
                <p className="text-sm text-gray-500 mb-4">Instructor: <span className="font-medium text-gray-700">{course.instructor}</span></p>
                
                <div className="mt-auto flex items-center gap-2">
                  <div className="flex">
                    {renderStars(course.rating)}
                  </div>
                  <span className="text-sm text-gray-500 font-medium">({course.reviews})</span>
                </div>
              </CardContent>

              <CardFooter className="p-5 pt-0 mt-auto">
                <Link to={`/courses/${course.id}`} className="w-full">
                  <Button className="w-full bg-blue-600 hover:bg-blue-700 font-semibold h-11 text-base">
                    Xem chi tiết
                  </Button>
                </Link>
              </CardFooter>
            </Card>
          ))}
        </div>
      ) : (
        <div className="text-center py-20 bg-white rounded-xl border border-dashed border-gray-300">
          <p className="text-lg text-gray-500">Không tìm thấy khóa học nào phù hợp với từ khóa của bạn.</p>
        </div>
      )}

      {/* 4. Phân trang (Pagination) */}
      {filteredCourses.length > 0 && (
        <div className="flex justify-center items-center gap-2 mt-12">
          <Button variant="outline" size="icon" className="h-10 w-10 text-gray-500" disabled>
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <Button variant="default" className="bg-blue-600 hover:bg-blue-700 h-10 w-10 p-0 font-medium">1</Button>
          <Button variant="outline" className="h-10 w-10 p-0 font-medium text-gray-700">2</Button>
          <Button variant="outline" className="h-10 w-10 p-0 font-medium text-gray-700">3</Button>
          <Button variant="outline" size="icon" className="h-10 w-10 text-gray-500">
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>
      )}

    </div>
  )
}
