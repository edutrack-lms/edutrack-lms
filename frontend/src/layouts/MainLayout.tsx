import { Outlet } from 'react-router-dom'

export function MainLayout() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b px-6 py-4 flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight">EduTrack LMS</h1>
        <nav>
          {/* Navigation items will go here */}
        </nav>
      </header>
      <main className="flex-1 container mx-auto py-6">
        <Outlet />
      </main>
    </div>
  )
}
