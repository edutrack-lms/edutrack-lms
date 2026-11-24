import { Outlet, Link } from "react-router-dom"
import { useAuthStore } from "@/store/authStore"
import { useAuthActions } from "@/hooks/useAuthActions"
import { GraduationCap, User as UserIcon, LogOut } from "lucide-react"
import { Button } from "@/components/ui/button"

export function PublicLayout() {
  const { user } = useAuthStore()
  const { handleLogout } = useAuthActions()

  return (
    <div className="flex flex-col min-h-screen bg-gray-50">
      {/* Header */}
      <header className="sticky top-0 z-50 w-full border-b bg-white shadow-sm">
        <div className="container mx-auto flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8">
          
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 text-blue-600">
            <GraduationCap className="h-8 w-8" />
            <span className="text-2xl font-bold tracking-tight">EduTrack</span>
          </Link>

          {/* Navigation Links (Centered) */}
          <nav className="hidden md:flex gap-8">
            <Link 
              to="/courses" 
              className="text-blue-600 font-semibold border-b-2 border-blue-600 pb-1"
            >
              Catalog
            </Link>
            {user && (
              <Link 
                to={`/${user.role}/dashboard`} 
                className="text-gray-500 font-medium hover:text-gray-900 transition-colors"
              >
                Dashboard
              </Link>
            )}
          </nav>

          {/* User Section */}
          <div className="flex items-center gap-4">
            {user ? (
              <div className="flex items-center gap-4">
                <div className="hidden sm:flex items-center gap-2 text-sm font-medium text-gray-700 bg-gray-100 px-3 py-1.5 rounded-full">
                  <UserIcon className="h-4 w-4" />
                  {user.name}
                </div>
                <Button variant="outline" size="sm" onClick={handleLogout} className="text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700">
                  <LogOut className="h-4 w-4 mr-2" />
                  Đăng xuất
                </Button>
              </div>
            ) : (
              <Link to="/login">
                <Button className="bg-blue-600 hover:bg-blue-700">
                  <UserIcon className="h-4 w-4 mr-2" />
                  Đăng nhập
                </Button>
              </Link>
            )}
          </div>
        </div>
        <nav aria-label="Điều hướng trên điện thoại" className="flex flex-wrap gap-4 border-t px-4 py-2 text-sm text-blue-700 md:hidden">
          <Link to="/courses">Khám phá khóa học</Link>
          {user && <Link to={`/${user.role}/dashboard`}>Khóa học của tôi</Link>}
        </nav>
      </header>

      {/* Main Content Area */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="bg-white border-t py-8 mt-12">
        <div className="container mx-auto px-4 text-center text-gray-500 text-sm">
          &copy; {new Date().getFullYear()} EduTrack LMS. Đồ án nhóm M1 - M5.
        </div>
      </footer>
    </div>
  )
}
