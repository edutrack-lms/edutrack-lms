import { Component } from 'react'
import type { ReactNode } from 'react'

export class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed ? <div role="alert" className="mx-auto max-w-lg space-y-4 p-8 text-center">
      <p>Không thể tải trang. Vui lòng tải lại để tiếp tục.</p>
      <button type="button" className="rounded-md bg-blue-600 px-4 py-2 text-white" onClick={() => window.location.reload()}>Tải lại trang</button>
    </div> : this.props.children
  }
}
