import { Navigate, Outlet } from "react-router-dom"
import { useAuthStore, type Role } from "@/store/authStore"
import { StatePage } from '@/components/design/StatePage'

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
      <StatePage code="403" title="Bạn không có quyền truy cập trang này." description="Hãy trở lại thư viện hoặc đăng nhập bằng tài khoản có vai trò phù hợp." />
    )
  }

  return <Outlet />
}
