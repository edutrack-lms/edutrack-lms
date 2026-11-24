import { Outlet, Link } from "react-router-dom"
import { useAuthStore } from "@/store/authStore"
import { useAuthActions } from "@/hooks/useAuthActions"
import { Button } from "@/components/ui/button"

export function StudentLayout() {
  const { user } = useAuthStore()
  const { handleLogout } = useAuthActions()

  return (
    <div className="flex flex-col min-h-screen">
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 bg-blue-600 text-white shadow-md">
        <Link to="/courses" className="text-xl font-bold">EduTrack</Link>
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden min-w-0 max-w-64 truncate sm:block">Xin chào, {user?.name}</span>
          <Button variant="secondary" size="sm" onClick={handleLogout}>Đăng xuất</Button>
        </div>
      </header>
      <nav aria-label="Điều hướng học viên" className="flex flex-wrap gap-4 border-b bg-white px-4 sm:px-6 py-3 text-sm text-blue-700">
        <Link to="/student/dashboard">Khóa học của tôi</Link><Link to="/courses">Khám phá khóa học</Link>
      </nav>
      <main className="min-w-0 flex-1 p-4 sm:p-6 bg-gray-50">
        <Outlet />
      </main>
    </div>
  )
}
