import { Outlet } from "react-router-dom"
import { useAuthStore } from "@/store/authStore"
import { useAuthActions } from "@/hooks/useAuthActions"
import { Button } from "@/components/ui/button"

export function AdminLayout() {
  const { user } = useAuthStore()
  const { handleLogout } = useAuthActions()

  return (
    <div className="flex flex-col min-h-screen">
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 bg-slate-900 text-white shadow-md">
        <div className="text-xl font-bold">EduTrack Admin</div>
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden min-w-0 max-w-64 truncate sm:block">Quản trị viên: {user?.name}</span>
          <Button variant="secondary" size="sm" onClick={handleLogout}>Đăng xuất</Button>
        </div>
      </header>
      <main className="min-w-0 flex-1 p-4 sm:p-6 bg-gray-50">
        <Outlet />
      </main>
    </div>
  )
}
