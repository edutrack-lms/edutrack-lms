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
              
              {/* Protected Course Detail (Requires Auth, uses Public Header) */}
              <Route element={<ProtectedRoute allowedRoles={['student', 'instructor', 'admin']} />}>
                <Route path="/courses/:id" element={<CourseDetail />} />
              </Route>
            </Route>

            {/* Protected Student Routes */}
            <Route element={<ProtectedRoute allowedRoles={['student']} />}>
              <Route path="/student" element={<StudentLayout />}>
                <Route path="dashboard" element={<div>Trang Dashboard của Sinh Viên</div>} />
              </Route>
            </Route>

            {/* Protected Instructor Routes */}
            <Route element={<ProtectedRoute allowedRoles={['instructor']} />}>
              <Route path="/instructor" element={<InstructorLayout />}>
                <Route path="dashboard" element={<div>Trang Dashboard của Giảng Viên</div>} />
                <Route path="courses/:id/edit" element={<CourseEditor />} />
              </Route>
            </Route>

            {/* Protected Admin Routes */}
            <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
              <Route path="/admin" element={<AdminLayout />}>
                <Route path="dashboard" element={<div>Trang Dashboard của Admin</div>} />
              </Route>
            </Route>
            
          </Routes>
        </AuthInitializer>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

export default App
