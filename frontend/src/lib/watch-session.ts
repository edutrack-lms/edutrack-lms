type Transport = {
  post: (url: string, body: unknown) => Promise<unknown>
  put: (url: string, body: unknown) => Promise<unknown>
}

// Measures elapsed playing time. It never subtracts media positions, multiplies
// by playbackRate, or writes progress/completion. Network loss retries the same
// cumulative counter/session, so the server can merge samples with MAX.
export function trackWatchSession(video: HTMLVideoElement, lessonId: string, transport: Transport,
  now = () => performance.now(), sessionId = crypto.randomUUID()) {
  const base = `/lessons/${lessonId}/watch-sessions`
  let ready = false, playing = false, started = false, stopped = false, disposed = false, inFlight = false
  let seconds = 0, previous = now(), lastSent = ''
  let pending: { sessionWatchSeconds: number; currentTime: number; ended: boolean } | null = null
  const accumulate = () => {
    const current = now()
    if (playing && ready) seconds += Math.max(0, current - previous) / 1000
    previous = current
  }
  const drain = async () => {
    if (inFlight || stopped || !pending) return
    inFlight = true
    let success = false
    try {
      if (!ready) {
        await transport.post(base, { sessionId })
        ready = true
        previous = now() // Count only after the server acknowledges the session.
      }
      const sample = pending
      pending = null
      const serialized = JSON.stringify(sample)
      if (serialized !== lastSent) {
        await transport.put(`${base}/${sessionId}`, sample)
        lastSent = serialized
      }
      success = true
    } catch (error) {
      const status = (error as { response?: { status?: number } }).response?.status
      if (status && status >= 400 && status < 500) stopped = true
      // Keep the latest cumulative counter for the next heartbeat/online event.
      if (!pending && !disposed) pending = snapshot()
    } finally {
      inFlight = false
      if (success && pending) void drain()
    }
  }
  const snapshot = () => {
    accumulate()
    return { sessionWatchSeconds: Math.floor(seconds * 100) / 100,
      currentTime: Math.max(0, Number.isFinite(video.currentTime) ? video.currentTime : 0), ended: video.ended || disposed }
  }
  const flush = () => {
    if (!started || stopped) return
    pending = snapshot()
    void drain()
  }
  const onPlaying = () => {
    accumulate()
    playing = true
    started = true
    flush()
  }
  const onStop = () => { accumulate(); playing = false; flush() }
  const onSeeked = () => {
    // Seeking itself never contributes time. Resume only if playable.
    if (!video.paused && video.readyState >= 3) onPlaying()
    else flush()
  }
  const listeners: [string, () => void][] = [
    ['playing', onPlaying], ['waiting', onStop], ['pause', onStop],
    ['seeking', onStop], ['seeked', onSeeked], ['ended', onStop], ['emptied', onStop],
  ]
  for (const [event, listener] of listeners) video.addEventListener(event, listener)
  window.addEventListener('online', flush)
  const timer = setInterval(flush, 10000)
  return () => {
    accumulate()
    playing = false
    disposed = true
    clearInterval(timer)
    window.removeEventListener('online', flush)
    for (const [event, listener] of listeners) video.removeEventListener(event, listener)
    flush() // Best effort on navigation; no background retry after disposal.
  }
}
