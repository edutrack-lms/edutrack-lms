import { useAuthStore } from '@/store/authStore'

export function Home() {
  const user = useAuthStore((state) => state.user)

  return (
    <div className="space-y-4">
      <h2 className="text-3xl font-bold tracking-tight">Welcome to EduTrack LMS</h2>
      {user ? (
        <p className="text-muted-foreground">Hello, {user.name} ({user.role})</p>
      ) : (
        <p className="text-muted-foreground">Please log in to continue.</p>
      )}
    </div>
  )
}
