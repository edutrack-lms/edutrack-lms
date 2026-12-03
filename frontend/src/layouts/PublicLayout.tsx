import { Outlet } from 'react-router-dom'
import { SiteHeader } from '@/components/design/SiteHeader'
import { SiteFooter } from '@/components/design/SiteFooter'
export function PublicLayout() {
  return <div className="site-shell"><SiteHeader /><main id="main-content" tabIndex={-1}><Outlet /></main><SiteFooter /></div>
}
