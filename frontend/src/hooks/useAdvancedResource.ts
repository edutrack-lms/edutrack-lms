import { useEffect, useState } from 'react'
import { advancedErrorMessage } from '@/lib/advancedAnalytics'

// Each panel owns its request. The loader identity changes with course/page/filter.
export function useAdvancedResource<T>(loader: (signal: AbortSignal) => Promise<T>) {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{ loader: typeof loader; attempt: number; data?: T; error?: string; loading: boolean }>({ loader, attempt, loading: true })
  useEffect(() => {
    let current = true
    const controller = new AbortController()
    void loader(controller.signal).then(
      data => { if (current) setState({ loader, attempt, data, loading: false }) },
      error => { if (current) setState({ loader, attempt, error: advancedErrorMessage(error), loading: false }) },
    )
    return () => { current = false; controller.abort() }
  }, [loader, attempt])
  // Hide stale data even in the render before effect cleanup runs.
  const visible = state.loader === loader && state.attempt === attempt ? state : { loading: true, data: undefined, error: undefined }
  return { ...visible, retry: () => setAttempt(value => value + 1) }
}
