import { useAuthStore } from '@/store/authStore'

export function initializePreviewAuth() {
  // Zustand retains its previous storage when given undefined. Replace it with
  // an explicit no-op adapter before setting the in-memory mock identity.
  useAuthStore.persist.setOptions({
    storage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    },
  })
  useAuthStore.setState({
    user: { id: 'mock-owner', name: 'Giảng viên mẫu', email: 'mock@example.invalid', role: 'instructor' },
    token: null,
    refreshToken: null,
  })
}
