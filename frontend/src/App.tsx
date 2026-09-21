import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Login } from '@/pages/auth/Login'
import { Register } from '@/pages/auth/Register'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { StudentLayout } from '@/layouts/StudentLayout'
import { InstructorLayout } from '@/layouts/InstructorLayout'
import { AdminLayout } from '@/layouts/AdminLayout'
import { AuthInitializer } from '@/components/AuthInitializer'

const queryClient = new QueryClient()

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthInitializer>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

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
