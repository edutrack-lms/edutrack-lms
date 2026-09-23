import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Role = 'student' | 'instructor' | 'admin'

interface User {
  id: string
  name: string
  email: string
  role: Role
}

interface AuthState {
  user: User | null
  token: string | null
  refreshToken: string | null
  setAuth: (user: User, token: string, refreshToken?: string) => void
  setUser: (user: User) => void
  logout: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      refreshToken: null,
      setAuth: (user, token, refreshToken) => set({ user, token, refreshToken: refreshToken || null }),
      setUser: (user) => set({ user }),
      logout: () => set({ user: null, token: null, refreshToken: null }),
    }),
    {
      name: 'auth-storage',
      // Chỉ lưu token vào localStorage để còn gọi /auth/me khi reload
      partialize: (state) => ({ token: state.token, refreshToken: state.refreshToken }),
    }
  )
)
