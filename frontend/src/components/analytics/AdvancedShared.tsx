import { Component } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'

export function AdvancedPanel({ title, loading, error, retry, children }: {
  title: string; loading: boolean; error?: string; retry: () => void; children: ReactNode
}) {
  return <section aria-label={title} className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs">
    <h2 className="mb-3 text-xl font-bold text-slate-900">{title}</h2>
    {loading ? <p data-testid="advanced-loading" role="status" aria-busy="true">Đang tải {title.toLocaleLowerCase('vi')}...</p>
      : error ? <div data-testid="advanced-error" role="alert" className="space-y-3 text-red-800">
        <p>{error}</p><Button data-testid="advanced-retry" variant="outline" onClick={retry}>Thử lại</Button>
      </div> : children}
  </section>
}
export function Empty({ children }: { children: ReactNode }) {
  return <p data-testid="advanced-empty" role="status" className="py-4 text-sm text-slate-600">{children}</p>
}
export function TableRegion({ label, children }: { label: string; children: ReactNode }) {
  return <div role="region" aria-label={label} tabIndex={0} className="max-w-full overflow-x-auto">{children}</div>
}
export function Pagination({ page, total, limit, onPage, label }: { page: number; total: number; limit: number; onPage: (page: number) => void; label: string }) {
  const pages = Math.max(1, Math.ceil(total / limit))
  return <nav aria-label={`Phân trang ${label}`} className="mt-4 flex flex-wrap items-center gap-3 text-sm">
    <Button variant="outline" aria-label={`${label}: trang trước`} disabled={page <= 1} onClick={() => onPage(Math.max(1, page - 1))}>Trước</Button>
    <span>Trang {page} / {pages} · Tổng {total}</span>
    <Button variant="outline" aria-label={`${label}: trang sau`} disabled={page >= pages} onClick={() => onPage(page + 1)}>Sau</Button>
  </nav>
}
export function GeneratedAt({ value }: { value: string }) {
  return <p className="mt-3 text-xs text-slate-500">Dữ liệu hiện tại · Thời điểm tổng hợp (UTC): <time dateTime={value}>{value}</time></p>
}
export class AdvancedChartBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <p role="status">Không thể hiển thị biểu đồ. Vui lòng xem bảng số liệu bên dưới.</p> : this.props.children }
}
export class AdvancedPanelBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed ? <AdvancedPanel title="Không thể hiển thị phần phân tích" loading={false} error="Dữ liệu không thể hiển thị. Vui lòng thử lại." retry={() => this.setState({ failed: false })}>{null}</AdvancedPanel> : this.props.children
  }
}
export const tableClass = 'w-full min-w-[680px] text-left text-sm [&_th]:p-3 [&_td]:p-3 [&_th]:font-semibold [&_tr]:border-b [&_th]:align-top [&_td]:align-top'
