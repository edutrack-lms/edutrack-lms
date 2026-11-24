import { lazy, Suspense } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { PublicLayout } from '@/layouts/PublicLayout'
import { StudentLayout } from '@/layouts/StudentLayout'
import { InstructorLayout } from '@/layouts/InstructorLayout'
import { AdminLayout } from '@/layouts/AdminLayout'
import { AuthInitializer } from '@/components/AuthInitializer'
import { PageBoundary } from '@/components/PageBoundary'
const Login = lazy(() => import('@/pages/auth/Login').then(module => ({ default: module.Login })))
const Register = lazy(() => import('@/pages/auth/Register').then(module => ({ default: module.Register })))
const CourseCatalog = lazy(() => import('@/pages/courses/CourseCatalog').then(module => ({ default: module.CourseCatalog })))
const CourseDetail = lazy(() => import('@/pages/courses/CourseDetail').then(module => ({ default: module.CourseDetail })))
const CourseEditor = lazy(() => import('@/pages/instructor/CourseEditor').then(module => ({ default: module.CourseEditor })))
const StudentDashboard = lazy(() => import('@/pages/student/StudentDashboard').then(module => ({ default: module.StudentDashboard })))
const InstructorDashboard = lazy(() => import('@/pages/instructor/InstructorDashboard').then(module => ({ default: module.InstructorDashboard })))

const queryClient = new QueryClient()

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthInitializer>
          <PageBoundary>
          <Suspense fallback={<p role="status" className="p-8 text-center text-slate-600">Đang tải trang...</p>}>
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
          </Suspense>
          </PageBoundary>
        </AuthInitializer>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

export default App
