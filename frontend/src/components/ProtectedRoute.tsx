import { Navigate, Outlet } from "react-router-dom"
import { useAuthStore, type Role } from "@/store/authStore"

interface ProtectedRouteProps {
  allowedRoles: Role[]
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, token } = useAuthStore()

  // 1. Không có token hoặc user -> văng ra trang login
  if (!token || !user) {
    return <Navigate to="/login" replace />
  }

  // 2. Không có quyền -> hiển thị màn hình báo lỗi 403
  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50">
        <h1 className="text-4xl font-bold text-red-500 mb-4">403</h1>
        <p className="text-lg text-gray-700">Bạn không có quyền truy cập trang này.</p>
      </div>
    )
  }

  return <Outlet />
}
