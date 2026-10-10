import { useState, useEffect } from "react"
import { useParams, useNavigate } from "react-router-dom"
import { useAuthStore } from "@/store/authStore"
import { api } from "@/lib/api"
import { PlayCircle, HelpCircle, CheckCircle2, ChevronDown, GraduationCap, Lock, Loader2, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { VideoPlayer } from "@/components/VideoPlayer"

interface VideoAsset {
  status: 'processing' | 'ready' | 'failed'
  storageUrl?: string
  duration?: number
}

interface Progress {
  percent: number
  completed: boolean
  lastPosition: number
}

interface Lesson {
  id: string
  title: string
  type: string
  duration?: string
  videoAsset?: VideoAsset | null
  progress?: Progress | null
}

interface Module {
  id: string
  title: string
  lessons: Lesson[]
}

interface Course {
  id: string
  title: string
  description: string
  instructorId: string
  image?: string
  isEnrolled: boolean
  modules: Module[]
}

export function CourseDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuthStore()
  
  const [course, setCourse] = useState<Course | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isEnrolling, setIsEnrolling] = useState(false)
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null)

  const fetchCourse = async () => {
    try {
      const res = await api.get(`/courses/${id}`)
      setCourse(res.data)
    } catch (error) {
      console.error("Lỗi lấy thông tin khóa học:", error)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchCourse()
  }, [id])

  // Tìm bài học đang được chọn
  const getActiveLesson = () => {
    if (!course) return null
    for (const m of course.modules) {
      const found = m.lessons.find(item => item.id === activeLessonId)
      if (found) return found
    }
    return null
  }
  const activeLesson = getActiveLesson()

  const handleEnroll = async () => {
    if (!user) {
      navigate("/login")
      return
    }
    
    setIsEnrolling(true)
    try {
      await api.post(`/courses/${id}/enroll`)
      await fetchCourse() // Fetch lại khóa học để có progress & videoAsset
    } catch (error: any) {
      if (error.response?.status === 409) {
        console.warn("Bạn đã enroll khóa học này rồi!")
        await fetchCourse()
      } else {
        console.error("Lỗi enroll:", error)
      }
    } finally {
      setIsEnrolling(false)
    }
  }

  // Render khu vực Hero (Banner hoặc Video Player)
  const renderHeroSection = () => {
    if (!course) return null

    if (activeLesson) {
      if (!course.isEnrolled) {
        return (
          <div className="w-full bg-slate-900 aspect-video flex flex-col items-center justify-center text-white p-6 text-center">
            <Lock className="h-16 w-16 text-slate-400 mb-4" />
            <h2 className="text-2xl font-bold mb-2">Cần Enroll để xem nội dung</h2>
            <p className="text-slate-400 mb-6">Bạn phải đăng ký khóa học này để có thể xem bài giảng "{activeLesson.title}".</p>
          </div>
        )
      }
      
      if (activeLesson.type === 'video') {
        const asset = activeLesson.videoAsset
        
        if (!asset) {
          return (
            <div className="w-full bg-slate-900 aspect-video flex flex-col items-center justify-center text-white text-center p-6">
              <AlertCircle className="h-12 w-12 text-slate-400 mb-4" />
              <p>Chưa có video cho bài học này.</p>
            </div>
          )
        }

        if (asset.status === 'processing') {
          return (
            <div className="w-full bg-slate-900 aspect-video flex flex-col items-center justify-center text-white text-center p-6">
              <Loader2 className="h-12 w-12 animate-spin text-blue-500 mb-4" />
              <p>Video đang được xử lý (Processing). Vui lòng quay lại sau!</p>
            </div>
          )
        }

        if (asset.status === 'failed') {
          return (
            <div className="w-full bg-slate-900 aspect-video flex flex-col items-center justify-center text-white text-center p-6">
              <AlertCircle className="h-12 w-12 text-red-500 mb-4" />
              <p>Video xử lý thất bại (Failed). Vui lòng liên hệ giảng viên.</p>
            </div>
          )
        }

        if (asset.status === 'ready' && asset.storageUrl) {
          return (
            <VideoPlayer 
              lessonId={activeLesson.id} 
              url={asset.storageUrl} 
              lastPosition={activeLesson.progress?.lastPosition || 0}
              onProgressUpdate={(newPercent, isCompleted) => {
                // Cập nhật progress hiển thị cục bộ từ response POST
                setCourse(prev => {
                  if (!prev) return prev
                  const updatedModules = prev.modules.map(mod => ({
                    ...mod,
                    lessons: mod.lessons.map(lesson => {
                      if (lesson.id === activeLesson.id) {
                        return {
                          ...lesson,
                          progress: {
                            ...lesson.progress,
                            percent: newPercent,
                            completed: isCompleted,
                            lastPosition: lesson.progress?.lastPosition || 0
                          }
                        }
                      }
                      return lesson
                    })
                  }))
                  return { ...prev, modules: updatedModules }
                })
              }}
            />
          )
        }
      }

      return (
        <div className="w-full bg-slate-900 aspect-video flex flex-col items-center justify-center text-white p-6 text-center">
          <HelpCircle className="h-12 w-12 text-orange-500 mb-4" />
          <p>Nội dung Quiz hoặc tài liệu hiện chưa được hỗ trợ trong phiên bản này.</p>
        </div>
      )
    }

    // Default Hero Banner
    return (
      <div className="w-full h-64 sm:h-80 bg-gray-100 relative flex items-center justify-center">
        {course.image ? (
          <img src={course.image} alt="Course Banner" className="w-full h-full object-cover" />
        ) : (
          <div className="text-3xl font-bold text-gray-300 uppercase">{course.title}</div>
        )}
      </div>
    )
  }

  if (isLoading) {
    return <div className="p-20 text-center"><Loader2 className="h-10 w-10 animate-spin text-blue-600 mx-auto" /></div>
  }

  if (!course) {
    return <div className="p-20 text-center text-xl text-red-500">Không tìm thấy khóa học!</div>
  }

  return (
    <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 max-w-5xl">
      {/* 1. HERO SECTION / PLAYER */}
      <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-200 mb-8">
        {renderHeroSection()}
        
        <div className="p-6 sm:p-8">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-900 tracking-tight uppercase mb-2">
            {activeLesson ? activeLesson.title : course.title}
          </h1>
          {!activeLesson && (
            <div className="flex items-center gap-2 text-lg text-gray-600 mb-8">
              <GraduationCap className="h-6 w-6 text-blue-600" />
              Instructor: <span className="font-semibold text-gray-900">{course.instructorId}</span>
            </div>
          )}
          
          {user?.role === 'student' && !course.isEnrolled && (
            <Button 
              onClick={handleEnroll} 
              disabled={isEnrolling}
              className="bg-blue-600 hover:bg-blue-700 h-12 px-8 text-lg font-bold transition-all shadow-md hover:shadow-lg mt-4"
            >
              {isEnrolling ? "ĐANG XỬ LÝ..." : "ENROLL NOW"}
            </Button>
          )}
          {user?.role === 'student' && course.isEnrolled && !activeLesson && (
            <Button disabled className="bg-green-600 hover:bg-green-600 opacity-100 h-12 px-8 text-lg font-bold mt-4">
              <CheckCircle2 className="mr-2 h-5 w-5" />
              ĐÃ ĐĂNG KÝ
            </Button>
          )}
        </div>
      </div>

      {/* 2. ABOUT THIS COURSE */}
      {!activeLesson && (
        <div className="mb-10">
          <h2 className="text-2xl font-bold text-gray-900 uppercase mb-4 tracking-tight">
            About this course
          </h2>
          <p className="text-gray-700 text-lg leading-relaxed">
            {course.description || "Chưa có mô tả."}
          </p>
        </div>
      )}

      {/* 3. COURSE CONTENT (Modules & Lessons) */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900 uppercase mb-6 tracking-tight">
          Course Content (Modules & Lessons)
        </h2>
        
        <div className="flex flex-col gap-4">
          {course.modules.map((module, index) => (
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
                  {module.lessons?.map((item) => (
                    <li 
                      key={item.id} 
                      onClick={() => setActiveLessonId(item.id)}
                      className={`flex items-center gap-4 p-4 cursor-pointer border-b border-gray-50 last:border-0 transition-colors ${activeLessonId === item.id ? 'bg-blue-50' : 'hover:bg-gray-50'}`}
                    >
                      {item.type === 'video' ? (
                        <PlayCircle className={`h-6 w-6 flex-shrink-0 ${activeLessonId === item.id ? 'text-blue-600' : 'text-blue-500'}`} />
                      ) : (
                        <HelpCircle className="h-6 w-6 text-orange-500 flex-shrink-0" />
                      )}
                      
                      <div className="flex flex-col">
                        <span className={`font-medium ${activeLessonId === item.id ? 'text-blue-800' : 'text-gray-700'}`}>
                          {item.title} {item.duration && <span className="text-gray-500 font-normal">({item.duration})</span>}
                        </span>
                        {course.isEnrolled && item.progress && (
                          <span className="text-xs text-slate-500 mt-1">Đã xem: {item.progress.percent}%</span>
                        )}
                      </div>

                      {/* Display Progress if completed */}
                      {course.isEnrolled && item.progress?.completed && (
                        <CheckCircle2 className="h-5 w-5 text-green-500 ml-auto" />
                      )}
                    </li>
                  ))}
                  {(!module.lessons || module.lessons.length === 0) && (
                    <li className="p-4 text-slate-500 italic">Chưa có bài học nào trong module này.</li>
                  )}
                </ul>
              </div>
            </details>
          ))}
        </div>
      </div>
    </div>
  )
}
