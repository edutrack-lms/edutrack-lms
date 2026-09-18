import { Outlet, useNavigate } from "react-router-dom"
import { useAuthStore } from "@/store/authStore"
import { Button } from "@/components/ui/button"

export function InstructorLayout() {
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate("/login")
  }

  return (
    <div className="flex flex-col min-h-screen">
      <header className="flex items-center justify-between px-6 py-4 bg-amber-600 text-white shadow-md">
        <div className="text-xl font-bold">EduTrack (Instructor)</div>
        <div className="flex items-center gap-4">
          <span>Xin chào Thầy/Cô, {user?.name}</span>
          <Button variant="secondary" size="sm" onClick={handleLogout}>Đăng xuất</Button>
        </div>
      </header>
      <main className="flex-1 p-6 bg-gray-50">
        <Outlet />
      </main>
    </div>
  )
}
