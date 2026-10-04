import { useState } from "react"
import { useParams, useNavigate } from "react-router-dom"
import { useAuthStore } from "@/store/authStore"
import { PlayCircle, HelpCircle, CheckCircle2, ChevronDown, GraduationCap } from "lucide-react"
import { Button } from "@/components/ui/button"

/**
 * Ghi chú Mapping API Contract (Sprint 3):
 * - `instructor`: Tên hiển thị mock UI (Thực tế API trả về `instructorId` hoặc nested object).
 * - `image`, `rating`, `reviews`: Các trường giao diện (presentation fields), có thể suy ra hoặc thêm sau.
 * - `isEnrolled`: Trạng thái FE suy ra từ response backend (Không nằm trong schema Course gốc).
 */
const MOCK_COURSE_DETAIL = {
  id: "1",
  title: "REACT MASTERY FOR BEGINNERS",
  instructor: "Nguyễn Minh Quân",
  description: "Đây là khóa học giúp bạn làm chủ React từ con số 0. Từ các khái niệm cơ bản như Components, Props, State cho đến các Hook nâng cao, React Router v7 và tích hợp API. Phù hợp cho người mới bắt đầu.",
  image: "https://placehold.co/1200x400/e2e8f0/475569?text=REACT+MASTERY+BANNER",
  isEnrolled: false,
  modules: [
    {
      id: "m1",
      title: "Module 1: Introduction",
      items: [
        { id: "l1", type: "video", title: "Lesson 1: What is React?", duration: "10:00" },
        { id: "l2", type: "video", title: "Lesson 2: Setting up Vite", duration: "05:30" },
        { id: "q1", type: "quiz", title: "Quiz 1: Basic concepts", duration: "10 mins" }
      ]
    },
    {
      id: "m2",
      title: "Module 2: Components & Props",
      items: [
        { id: "l3", type: "video", title: "Lesson 1: Functional Components", duration: "15:20" },
        { id: "l4", type: "video", title: "Lesson 2: Passing Props", duration: "12:45" },
        { id: "q2", type: "quiz", title: "Quiz 2: Props drill", duration: "15 mins" }
      ]
    },
    {
      id: "m3",
      title: "Module 3: State & Lifecycle",
      items: [
        { id: "l5", type: "video", title: "Lesson 1: useState Hook", duration: "20:00" },
        { id: "l6", type: "video", title: "Lesson 2: useEffect Basics", duration: "18:10" }
      ]
    }
  ]
}

export function CourseDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuthStore()
  
  const [isEnrolling, setIsEnrolling] = useState(false)
  const [isEnrolled, setIsEnrolled] = useState(MOCK_COURSE_DETAIL.isEnrolled)

  // Nút ENROLL NOW mô phỏng luồng enrollment bằng Mock Data.
  const handleEnroll = () => {
    // Chỉ cho phép student đăng ký. Nếu chưa đăng nhập, đá về /login.
    if (!user) {
      navigate("/login")
      return
    }
    
    setIsEnrolling(true)
    setTimeout(() => {
      setIsEnrolling(false)
      setIsEnrolled(true)
      console.log(`Mock: Enrollment successful for course ${id}`)
      // TODO: Tương lai sẽ gọi API thật: POST /api/v1/courses/${id}/enroll
      // Backend sẽ kiểm tra role, publish status và trùng lặp enrollment.
    }, 1000)
  }

  return (
    <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 max-w-5xl">
      
      {/* 1. HERO SECTION */}
      <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-200 mb-8">
        <div className="w-full h-64 sm:h-80 bg-gray-100 relative">
          <img 
            src={MOCK_COURSE_DETAIL.image} 
            alt="Course Banner" 
            className="w-full h-full object-cover"
          />
        </div>
        <div className="p-6 sm:p-8">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-900 tracking-tight uppercase mb-2">
            {MOCK_COURSE_DETAIL.title}
          </h1>
          <div className="flex items-center gap-2 text-lg text-gray-600 mb-8">
            <GraduationCap className="h-6 w-6 text-blue-600" />
            Instructor: <span className="font-semibold text-gray-900">{MOCK_COURSE_DETAIL.instructor}</span>
          </div>
          
          {user?.role === 'student' && (
            isEnrolled ? (
              <Button disabled className="bg-green-600 hover:bg-green-600 opacity-100 h-12 px-8 text-lg font-bold">
                <CheckCircle2 className="mr-2 h-5 w-5" />
                ĐÃ ĐĂNG KÝ
              </Button>
            ) : (
              <Button 
                onClick={handleEnroll} 
                disabled={isEnrolling}
                className="bg-blue-600 hover:bg-blue-700 h-12 px-8 text-lg font-bold transition-all shadow-md hover:shadow-lg"
              >
                {isEnrolling ? "ĐANG XỬ LÝ..." : "ENROLL NOW"}
              </Button>
            )
          )}
        </div>
      </div>

      {/* 2. ABOUT THIS COURSE */}
      <div className="mb-10">
        <h2 className="text-2xl font-bold text-gray-900 uppercase mb-4 tracking-tight">
          About this course
        </h2>
        <p className="text-gray-700 text-lg leading-relaxed">
          {MOCK_COURSE_DETAIL.description}
        </p>
      </div>

      {/* 3. COURSE CONTENT (Modules & Lessons) */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900 uppercase mb-6 tracking-tight">
          Course Content (Modules & Lessons)
        </h2>
        
        <div className="flex flex-col gap-4">
          {MOCK_COURSE_DETAIL.modules.map((module, index) => (
            <details 
              key={module.id} 
              className="group bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden mb-3"
              open={index === 0} 
            >
              <summary className="flex items-center gap-3 p-4 bg-slate-50 cursor-pointer hover:bg-slate-100 transition-colors font-semibold text-lg text-gray-900 list-none">
                <ChevronDown className="h-5 w-5 text-gray-600 transition-transform group-open:-rotate-180" />
                {module.title}
              </summary>
              
              <div className="border-t border-gray-100 bg-white">
                <ul className="flex flex-col">
                  {module.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-4 p-4 hover:bg-gray-50 border-b border-gray-50 last:border-0 transition-colors">
                      {item.type === 'video' ? (
                        <PlayCircle className="h-6 w-6 text-blue-500 flex-shrink-0" />
                      ) : (
                        <HelpCircle className="h-6 w-6 text-orange-500 flex-shrink-0" />
                      )}
                      
                      <span className="text-gray-700 font-medium">
                        {item.title} <span className="text-gray-500 font-normal">({item.duration})</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </details>
          ))}
        </div>
      </div>

    </div>
  )
}
