import { useEffect, useState } from 'react'
import { useAuthStore } from '@/store/authStore'
import { api } from '@/lib/api'
import { Loader2 } from 'lucide-react'
import { useAuthActions } from '@/hooks/useAuthActions'

export function AuthInitializer({ children }: { children: React.ReactNode }) {
  const { token, user, setUser } = useAuthStore()
  const { handleLogout } = useAuthActions()
  const [isInitializing, setIsInitializing] = useState(true)

  useEffect(() => {
    const initAuth = async () => {
      // 1. Không có token -> Bỏ qua, coi như chưa đăng nhập
      if (!token) {
        setIsInitializing(false)
        return
      }

      // 2. Nếu đã có token nhưng chưa có user (Vừa F5) -> Gọi API lấy user
      if (!user) {
        try {
          const response = await api.get('/auth/me')
          setUser(response.data) // Chỉnh sửa theo đúng OpenAPI contract
        } catch (error) {
          // Bảo mật (SEC-05): Không in chi tiết lỗi ra console
          console.error('Session expired or invalid token')
          handleLogout()
        }
      }
      
      setIsInitializing(false)
    }

    initAuth()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // Chỉ chạy 1 lần lúc app mount

  if (isInitializing) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-gray-50">
        <Loader2 className="h-10 w-10 animate-spin text-blue-600" />
        <span className="ml-4 text-xl font-medium text-gray-700">Đang khởi tạo phiên đăng nhập...</span>
      </div>
    )
  }

  return <>{children}</>
}
