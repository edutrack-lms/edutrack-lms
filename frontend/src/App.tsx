import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Login } from '@/pages/auth/Login'
import { Register } from '@/pages/auth/Register'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { PublicLayout } from '@/layouts/PublicLayout'
import { StudentLayout } from '@/layouts/StudentLayout'
import { InstructorLayout } from '@/layouts/InstructorLayout'
import { AdminLayout } from '@/layouts/AdminLayout'
import { AuthInitializer } from '@/components/AuthInitializer'
import { CourseCatalog } from '@/pages/courses/CourseCatalog'
import { CourseDetail } from '@/pages/courses/CourseDetail'
import { CourseEditor } from '@/pages/instructor/CourseEditor'
import { StudentDashboard } from '@/pages/student/StudentDashboard'
import { InstructorDashboard } from '@/pages/instructor/InstructorDashboard'

const queryClient = new QueryClient()

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthInitializer>
          <Routes>
            {/* Public Auth Routes (No layout) */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            {/* Public Layout Routes (Has Header) */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<Navigate to="/courses" replace />} />
              <Route path="/courses" element={<CourseCatalog />} />
              <Route path="/courses/:id" element={<CourseDetail />} />
            </Route>

            {/* Protected Student Routes */}
            <Route element={<ProtectedRoute allowedRoles={['student']} />}>
              <Route path="/student" element={<StudentLayout />}>
                <Route path="dashboard" element={<StudentDashboard />} />
              </Route>
            </Route>

            {/* Protected Instructor Routes */}
            <Route element={<ProtectedRoute allowedRoles={['instructor']} />}>
              <Route path="/instructor" element={<InstructorLayout />}>
                <Route path="dashboard" element={<InstructorDashboard />} />
                <Route path="courses" element={<div className="p-8 text-center text-gray-500 text-xl font-medium mt-10">Danh sách khóa học (Đang phát triển ở Sprint sau)</div>} />
                <Route path="courses/:id/edit" element={<CourseEditor />} />
              </Route>
            </Route>

            {/* Protected Admin Routes */}
            <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
              <Route path="/admin" element={<AdminLayout />}>
                <Route path="dashboard" element={<InstructorDashboard />} />
              </Route>
            </Route>
            
          </Routes>
        </AuthInitializer>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

export default App
