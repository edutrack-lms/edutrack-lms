import { useState } from "react"
import { ChevronDown, ChevronRight, FileText, Plus, HelpCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { QuizEditor } from "@/components/quiz/QuizEditor"
import type { QuizDefinition } from "@/types/quiz"

type Lesson = { 
  id: string
  title: string
  type: "video" | "quiz"
  quizId?: string | null
  contentUrl?: string
  content?: string
  orderIndex?: number
  required?: boolean
}

type Module = { id: string; title: string; orderIndex?: number; lessons: Lesson[] }

const INITIAL_DATA: Module[] = [
  {
    id: "m1",
    title: "Module 1: Intro",
    orderIndex: 1,
    lessons: [
      { id: "l1", title: "Lesson 1: Intro", type: "video", content: "", contentUrl: "intro.mp4", orderIndex: 1 },
      { id: "q1", title: "Quiz 1: Kiến thức nền tảng", type: "quiz", orderIndex: 2 }
    ]
  },
  {
    id: "m2",
    title: "Module 2: Components",
    orderIndex: 2,
    lessons: [
      { id: "l2", title: "Lesson 2 (Video)", type: "video", orderIndex: 1 }
    ]
  }
]

export function CourseEditor() {
  const [modules, setModules] = useState<Module[]>(INITIAL_DATA)
  const [activeModuleId, setActiveModuleId] = useState<string>("m1")
  const [activeLessonId, setActiveLessonId] = useState<string | null>("l1")

  // Lấy lesson đang được chọn để bind vào Form
  const getActiveLesson = () => {
    for (const m of modules) {
      const found = m.lessons.find((l) => l.id === activeLessonId)
      if (found) return found
    }
    return null
  }
  const activeLesson = getActiveLesson()

  // Xử lý thay đổi dữ liệu trong form
  const handleLessonUpdate = (field: keyof Lesson, value: any) => {
    setModules(prev => prev.map(m => ({
      ...m,
      lessons: m.lessons.map(l => l.id === activeLessonId ? { ...l, [field]: value } : l)
    })))
  }

  // Khi Quiz được tạo hoặc cập nhật từ QuizEditor
  const handleQuizUpdated = (quiz: QuizDefinition) => {
    setModules(prev => prev.map(m => ({
      ...m,
      lessons: m.lessons.map(l => l.id === activeLessonId ? { ...l, quizId: quiz.id } : l)
    })))
  }

  const handleSaveDraft = () => {
    console.log("Mock: Gọi API PATCH /api/v1/courses/:id")
  }
  
  const handlePublish = () => {
    console.log("Mock: Gọi API POST /api/v1/courses/:id/publish")
  }

  return (
    <div className="max-w-7xl mx-auto pb-20">
      
      {/* 1. Page Header & Actions */}
      <div className="mb-6">
        <h1 className="text-3xl font-extrabold text-[#1a2b4b] mb-4">
          EDIT COURSE: React Mastery
        </h1>
        <div className="flex gap-3">
          <Button variant="outline" onClick={handleSaveDraft} className="font-semibold px-6 h-10 border-slate-300">
            Save Draft
          </Button>
          <Button onClick={handlePublish} className="bg-[#1b64f2] hover:bg-blue-700 font-semibold px-6 h-10">
            Publish Course
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* CỘT TRÁI: COURSE STRUCTURE */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md shadow-sm h-fit">
          <div className="p-4 border-b border-slate-200 bg-slate-50 rounded-t-md">
            <h2 className="text-lg font-bold text-[#1a2b4b]">COURSE STRUCTURE</h2>
          </div>
          
          <div className="p-4 space-y-4">
            {modules.map((mod) => (
              <div key={mod.id} className="border border-transparent">
                {/* Module Header */}
                <div 
                  className="flex items-center gap-2 cursor-pointer mb-2"
                  onClick={() => setActiveModuleId(activeModuleId === mod.id ? "" : mod.id)}
                >
                  {activeModuleId === mod.id ? (
                    <ChevronDown className="h-5 w-5 text-blue-600" />
                  ) : (
                    <ChevronRight className="h-5 w-5 text-slate-500" />
                  )}
                  <span className="font-bold text-[#1a2b4b] text-base">{mod.title}</span>
                </div>

                {/* Lessons List */}
                {activeModuleId === mod.id && (
                  <div className="ml-5 border-l-2 border-slate-100 pl-4 space-y-2 mb-4">
                    {mod.lessons.map(lesson => (
                      <div 
                        key={lesson.id}
                        onClick={() => setActiveLessonId(lesson.id)}
                        className={`flex items-center gap-3 p-2.5 rounded-md cursor-pointer transition-colors ${
                          activeLessonId === lesson.id 
                            ? "bg-[#eef2ff] border border-blue-100" 
                            : "hover:bg-slate-50 border border-transparent"
                        }`}
                      >
                        {lesson.type === 'video' ? (
                          <FileText className={`h-5 w-5 ${activeLessonId === lesson.id ? 'text-blue-600' : 'text-slate-500'}`} />
                        ) : (
                          <HelpCircle className={`h-5 w-5 ${activeLessonId === lesson.id ? 'text-purple-600' : 'text-purple-500'}`} />
                        )}
                        <span className={`text-sm ${activeLessonId === lesson.id ? 'font-medium text-blue-900' : 'text-slate-700'}`}>
                          {lesson.title} {lesson.type === 'quiz' && "(Quiz)"}
                        </span>
                      </div>
                    ))}
                    
                    {/* Add Lesson Button */}
                    <button className="flex items-center justify-center gap-2 w-full mt-2 py-2 border border-blue-200 bg-slate-50/50 hover:bg-slate-50 rounded text-sm text-slate-700 font-medium">
                      <Plus className="h-4 w-4 text-blue-600" /> Add Lesson/Quiz
                    </button>
                  </div>
                )}
              </div>
            ))}
            
            {/* Add Module Button */}
            <div className="pt-2 border-t border-slate-100">
              <button className="flex items-center justify-center gap-2 w-full py-2 border border-blue-200 bg-slate-50/50 hover:bg-slate-50 rounded text-sm text-[#1a2b4b] font-bold">
                <Plus className="h-4 w-4 text-blue-600" /> Add Module
              </button>
            </div>
          </div>
        </div>

        {/* CỘT PHẢI: CONTENT EDITOR */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md shadow-sm h-fit">
          <div className="p-4 border-b border-slate-200 bg-slate-50 rounded-t-md">
            <h2 className="text-lg font-bold text-[#1a2b4b]">CONTENT EDITOR</h2>
          </div>
          
          <div className="p-6">
            {activeLesson ? (
              <div className="space-y-6">
                
                {/* Title */}
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label className="text-right font-bold text-slate-900">Title:</Label>
                  <Input 
                    className="col-span-3 border-slate-300" 
                    value={activeLesson.title}
                    onChange={(e) => handleLessonUpdate("title", e.target.value)}
                  />
                </div>

                {/* Type */}
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label className="text-right font-bold text-slate-900">Type:</Label>
                  <div className="col-span-3 flex items-center gap-6">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input 
                        type="radio" 
                        name="type" 
                        value="video"
                        className="w-4 h-4 text-blue-600 border-slate-300 focus:ring-blue-500"
                        checked={activeLesson.type === 'video'}
                        onChange={(e) => handleLessonUpdate("type", e.target.value)}
                      />
                      <span className="text-slate-900">Video</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input 
                        type="radio" 
                        name="type" 
                        value="quiz"
                        className="w-4 h-4 text-blue-600 border-slate-300 focus:ring-blue-500"
                        checked={activeLesson.type === 'quiz'}
                        onChange={(e) => handleLessonUpdate("type", e.target.value)}
                      />
                      <span className="text-slate-900">Quiz</span>
                    </label>
                  </div>
                </div>

                {/* Phần dành cho VIDEO */}
                {activeLesson.type === 'video' && (
                  <>
                    <div className="grid grid-cols-4 items-center gap-4">
                      <Label className="text-right font-bold text-slate-900">Upload Video:</Label>
                      <div className="col-span-3 flex items-center gap-0 border border-slate-300 rounded-md overflow-hidden">
                        <button className="bg-slate-100 hover:bg-slate-200 border-r border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 whitespace-nowrap">
                          Choose File...
                        </button>
                        <div className="px-3 py-2 text-sm text-slate-600 flex-1 truncate bg-white">
                          {activeLesson.contentUrl || "No file chosen"}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <Label className="font-bold text-slate-900 block">Content (Description):</Label>
                      <textarea 
                        className="w-full h-40 p-3 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none text-slate-700"
                        placeholder="Nhập text mô tả bài học..."
                        value={activeLesson.content || ""}
                        onChange={(e) => handleLessonUpdate("content", e.target.value)}
                      />
                    </div>
                  </>
                )}

                {/* Phần dành cho QUIZ: Render QuizEditor component */}
                {activeLesson.type === 'quiz' && (
                  <div className="pt-4 border-t border-slate-200">
                    <QuizEditor 
                      key={activeLesson.id}
                      lessonId={activeLesson.id}
                      existingQuizId={activeLesson.quizId}
                      onQuizUpdated={handleQuizUpdated}
                    />
                  </div>
                )}

              </div>
            ) : (
              <div className="text-center py-20 text-slate-500">
                Vui lòng chọn một bài học ở cột bên trái để chỉnh sửa.
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  )
}
