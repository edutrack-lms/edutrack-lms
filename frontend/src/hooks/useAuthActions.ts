import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'

export const useAuthActions = () => {
  const navigate = useNavigate()
  const logout = useAuthStore((state) => state.logout)

  const handleLogout = () => {
    // 1. Xóa user, access token, refresh token khỏi store (và localStorage qua persist)
    logout()
    // 2. Chuyển hướng người dùng về trang đăng nhập
    navigate('/login', { replace: true })
  }

  return { handleLogout }
}
