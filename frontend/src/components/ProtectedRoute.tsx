import { Navigate, Outlet } from "react-router-dom"
import { useAuthStore, type Role } from "@/store/authStore"

interface ProtectedRouteProps {
  allowedRoles: Role[]
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, token } = useAuthStore()

  if (!token || !user) {
    return <Navigate to="/login" replace />
  }

  if (!allowedRoles.includes(user.role)) {
    // Trả về trang 403 Forbidden hoặc đẩy về dashboard tương ứng
    return <div className="p-8 text-center text-red-500">403 - Bạn không có quyền truy cập trang này.</div>
  }

  return <Outlet />
}
