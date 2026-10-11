import { useRef, useEffect, useState, useCallback } from "react"
import { api } from "@/lib/api"
import { AlertCircle } from "lucide-react"

interface VideoPlayerProps {
  lessonId: string
  url: string
  durationFromDB: number
  lastPosition?: number
  canTrackProgress?: boolean
  onProgressUpdate?: (lessonId: string, percent: number, completed: boolean, lastPosition: number) => void
}

export function VideoPlayer({ lessonId, url, durationFromDB, lastPosition = 0, canTrackProgress = true, onProgressUpdate }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  
  const isMountedRef = useRef(true)
  const isSyncingRef = useRef(false)
  const isPlayingRef = useRef(false)
  const pendingSnapshotRef = useRef<{ lessonId: string; watchedSeconds: number } | null>(null)
  const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const stopTrackingRef = useRef(!canTrackProgress)
  
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'error' | 'retrying'>('idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const executeSaveRef = useRef<((snapshotLessonId: string, watchedSeconds: number) => Promise<void>) | null>(null)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  useEffect(() => {
    stopTrackingRef.current = !canTrackProgress
  }, [canTrackProgress])

  // 1. Resume
  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const handleLoadedMetadata = () => {
      if (lastPosition > 0 && lastPosition < video.duration) {
        video.currentTime = lastPosition
      }
    }

    video.addEventListener("loadedmetadata", handleLoadedMetadata)
    return () => {
      video.removeEventListener("loadedmetadata", handleLoadedMetadata)
    }
  }, [lessonId, lastPosition, url])

  // Hàm thực thi lưu tiến độ
  const executeSave = useCallback(async (snapshotLessonId: string, watchedSeconds: number) => {
    if (stopTrackingRef.current || !canTrackProgress) return

    try {
      isSyncingRef.current = true
      if (isMountedRef.current) setSyncState('syncing')
      
      const response = await api.post(`/lessons/${snapshotLessonId}/progress`, {
        watchedSeconds
      })
      
      if (isMountedRef.current) {
        setSyncState('idle')
        setErrorMessage(null)
      }
      
      if (response.data && onProgressUpdate) {
        onProgressUpdate(snapshotLessonId, response.data.percent, response.data.completed, response.data.lastPosition)
      }
    } catch (error: any) {
      console.error("Lỗi khi lưu tiến độ:", error)
      const status = error.response?.status
      
      if (status === 403) {
        if (isMountedRef.current) {
          setSyncState('error')
          setErrorMessage("Bạn không có quyền lưu tiến độ bài học này.")
        }
        stopTrackingRef.current = true // Từ bỏ phiên theo dõi
      } else if (status === 400) {
        if (isMountedRef.current) {
          setSyncState('error')
          setErrorMessage("Dữ liệu lưu không hợp lệ (400).")
        }
        stopTrackingRef.current = true
      } else if (!error.response || status >= 500) {
        // Lỗi mạng hoặc server -> Lên lịch thử lại
        if (isMountedRef.current) {
          setSyncState('retrying')
          setErrorMessage("Mất kết nối mạng. Đang thử lại...")
        }
        
        // Đảm bảo chỉ có 1 timer retry duy nhất
        if (retryTimeoutRef.current) {
          clearTimeout(retryTimeoutRef.current)
        }
        
        retryTimeoutRef.current = setTimeout(() => {
          retryTimeoutRef.current = null
          // Luôn ưu tiên vị trí mới nhất nếu có trong hàng đợi pending
          const targetLessonId = pendingSnapshotRef.current?.lessonId ?? snapshotLessonId
          const targetSeconds = pendingSnapshotRef.current?.watchedSeconds ?? watchedSeconds
          pendingSnapshotRef.current = null
          executeSaveRef.current?.(targetLessonId, targetSeconds)
        }, 5000)
      }
    } finally {
      isSyncingRef.current = false
      
      // Nếu có pending snapshot mới nhất lúc đang sync/retrying, xử lý tiếp (chỉ khi không đang retrying)
      if (pendingSnapshotRef.current && !retryTimeoutRef.current && !stopTrackingRef.current) {
        const nextSnapshot = pendingSnapshotRef.current
        pendingSnapshotRef.current = null
        executeSaveRef.current?.(nextSnapshot.lessonId, nextSnapshot.watchedSeconds)
      }
    }
  }, [canTrackProgress, onProgressUpdate])

  useEffect(() => {
    executeSaveRef.current = executeSave
  }, [executeSave])

  // Hàm điều phối request
  const scheduleSaveProgress = useCallback(() => {
    if (stopTrackingRef.current || !canTrackProgress) return
    
    const video = videoRef.current
    if (!video) return

    const currentTime = Math.floor(video.currentTime)
    if (!Number.isFinite(currentTime) || currentTime < 0) return

    const watchedSeconds = Math.min(currentTime, durationFromDB > 0 ? durationFromDB : Math.floor(video.duration || 0))
    const snapshot = { lessonId, watchedSeconds }

    if (isSyncingRef.current || retryTimeoutRef.current) {
      // Đang có request xử lý hoặc đang chờ retry, cập nhật pending
      pendingSnapshotRef.current = snapshot
      return
    }

    executeSave(snapshot.lessonId, snapshot.watchedSeconds)
  }, [lessonId, durationFromDB, executeSave, canTrackProgress])

  // 2. Vòng đời đồng bộ
  useEffect(() => {
    const intervalId = setInterval(() => {
      if (isPlayingRef.current) {
        scheduleSaveProgress()
      }
    }, 10000)

    return () => {
      clearInterval(intervalId)
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current)
        retryTimeoutRef.current = null
      }
      // Khi unmount, lưu snapshot cuối cùng nếu có
      scheduleSaveProgress()
      
      // Xử lý nốt pending request nếu có
      if (pendingSnapshotRef.current && !isSyncingRef.current) {
        const finalSnapshot = pendingSnapshotRef.current
        pendingSnapshotRef.current = null
        executeSave(finalSnapshot.lessonId, finalSnapshot.watchedSeconds)
      }
    }
  }, [scheduleSaveProgress, executeSave])

  const handlePlay = () => {
    isPlayingRef.current = true
    // Nếu đang có lỗi mạng trước đó nhưng có mạng lại (đoán vậy do play), thử lại ngay
    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current)
      retryTimeoutRef.current = null
      if (pendingSnapshotRef.current) {
        const snap = pendingSnapshotRef.current
        pendingSnapshotRef.current = null
        executeSave(snap.lessonId, snap.watchedSeconds)
      } else {
        scheduleSaveProgress()
      }
    }
  }
  
  const handlePause = () => {
    isPlayingRef.current = false
    scheduleSaveProgress()
  }
  
  const handleEnded = () => {
    isPlayingRef.current = false
    scheduleSaveProgress()
  }

  return (
    <div className="w-full bg-black aspect-video relative flex items-center justify-center">
      {syncState === 'error' && (
        <div className="absolute top-2 right-2 bg-red-500/90 text-white text-xs px-3 py-1.5 rounded-md flex items-center gap-2 z-10">
          <AlertCircle className="w-4 h-4" />
          {errorMessage}
        </div>
      )}
      {syncState === 'retrying' && (
        <div className="absolute top-2 right-2 bg-orange-500/90 text-white text-xs px-3 py-1.5 rounded-md flex items-center gap-2 z-10">
          <AlertCircle className="w-4 h-4" />
          {errorMessage}
        </div>
      )}
      <video
        ref={videoRef}
        src={url}
        controls
        className="w-full h-full object-contain"
        onPlay={handlePlay}
        onPause={handlePause}
        onEnded={handleEnded}
      >
        Trình duyệt của bạn không hỗ trợ thẻ video.
      </video>
    </div>
  )
}
