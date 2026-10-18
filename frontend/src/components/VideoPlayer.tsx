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
  
  // Lưu vị trí thời gian mới nhất kể cả khi ref video bị unmount/tháo rời
  const lastKnownTimeRef = useRef(0)
  
  // Cờ theo dõi tương tác thực tế từ học viên (tránh ghi đè về 0 khi mới mở/unmount trong StrictMode)
  const hasInteractedRef = useRef(false)
  const isSeekingForResumeRef = useRef(false)
  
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
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current)
        retryTimeoutRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    stopTrackingRef.current = !canTrackProgress
    if (!canTrackProgress) {
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current)
        retryTimeoutRef.current = null
      }
      pendingSnapshotRef.current = null
    }
  }, [canTrackProgress])

  // 1. Resume
  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const targetTime = Number(lastPosition) || 0
    if (targetTime <= 0) return

    let isResumed = false
    let retryTimer1: ReturnType<typeof setTimeout> | null = null
    let retryTimer2: ReturnType<typeof setTimeout> | null = null

    const applyResume = () => {
      if (isResumed && Math.abs(video.currentTime - targetTime) <= 1) return
      if (video.readyState >= 1) { // HAVE_METADATA
        try {
          isSeekingForResumeRef.current = true
          video.currentTime = targetTime
          lastKnownTimeRef.current = Math.floor(targetTime)
          isResumed = true
        } catch (e) {
          console.warn("Không thể tua video:", e)
        }
      }
    }

    applyResume()

    video.addEventListener("loadedmetadata", applyResume)
    video.addEventListener("loadeddata", applyResume)
    video.addEventListener("canplay", applyResume)

    // Đảm bảo tua đúng vị trí kể cả khi Chromium khởi tạo pipeline trễ hoặc không có Range
    retryTimer1 = setTimeout(() => {
      if (!hasInteractedRef.current && Math.abs(video.currentTime - targetTime) > 1) {
        applyResume()
      }
    }, 100)

    retryTimer2 = setTimeout(() => {
      if (!hasInteractedRef.current && Math.abs(video.currentTime - targetTime) > 1) {
        applyResume()
      }
    }, 300)

    return () => {
      if (retryTimer1) clearTimeout(retryTimer1)
      if (retryTimer2) clearTimeout(retryTimer2)
      video.removeEventListener("loadedmetadata", applyResume)
      video.removeEventListener("loadeddata", applyResume)
      video.removeEventListener("canplay", applyResume)
    }
  }, [lessonId, lastPosition, url])

  // Hàm thực thi lưu tiến độ
  const executeSave = useCallback(async (snapshotLessonId: string, watchedSeconds: number) => {
    if (stopTrackingRef.current || !canTrackProgress || !hasInteractedRef.current) return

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
        pendingSnapshotRef.current = null
      } else if (status === 400) {
        if (isMountedRef.current) {
          setSyncState('error')
          setErrorMessage("Dữ liệu lưu không hợp lệ (400).")
        }
        stopTrackingRef.current = true
        pendingSnapshotRef.current = null
      } else if (!error.response || status >= 500) {
        // Lỗi mạng hoặc server -> Lên lịch thử lại CHỈ KHI component CÒN MOUNT
        if (!isMountedRef.current) {
          // Rời player: Dập tắt hoàn toàn retry, không bao giờ gửi tiếp request cũ
          return
        }

        setSyncState('retrying')
        setErrorMessage("Mất kết nối mạng. Đang thử lại...")
        
        // Đảm bảo chỉ có 1 timer retry duy nhất
        if (retryTimeoutRef.current) {
          clearTimeout(retryTimeoutRef.current)
        }
        
        retryTimeoutRef.current = setTimeout(() => {
          retryTimeoutRef.current = null
          if (!isMountedRef.current || stopTrackingRef.current) return
          // Luôn ưu tiên vị trí mới nhất nếu có trong hàng đợi pending
          const targetLessonId = pendingSnapshotRef.current?.lessonId ?? snapshotLessonId
          const targetSeconds = pendingSnapshotRef.current?.watchedSeconds ?? watchedSeconds
          pendingSnapshotRef.current = null
          executeSaveRef.current?.(targetLessonId, targetSeconds)
        }, 5000)
      }
    } finally {
      isSyncingRef.current = false
      
      // Nếu đang trong lịch hẹn retry (lỗi mạng), TUYỆT ĐỐI GIỮ NGUYÊN pendingSnapshotRef để timer retry đọc!
      // Chỉ khi không có retry timer thì mới lấy snapshot ra gửi tiếp
      if (retryTimeoutRef.current) {
        // Đang chờ retry: không động vào pendingSnapshotRef.current, timer retry sẽ đọc vị trí mới nhất
      } else if (pendingSnapshotRef.current && !stopTrackingRef.current) {
        const nextSnapshot = pendingSnapshotRef.current
        pendingSnapshotRef.current = null // Chỉ xóa khi thực sự lấy ra gửi
        executeSaveRef.current?.(nextSnapshot.lessonId, nextSnapshot.watchedSeconds)
      }
    }
  }, [canTrackProgress, onProgressUpdate])

  useEffect(() => {
    executeSaveRef.current = executeSave
  }, [executeSave])

  // Hàm điều phối request
  const scheduleSaveProgress = useCallback(() => {
    if (stopTrackingRef.current || !canTrackProgress || !hasInteractedRef.current) return
    
    const video = videoRef.current
    const rawTime = video ? Math.floor(video.currentTime) : lastKnownTimeRef.current
    if (!Number.isFinite(rawTime) || rawTime < 0) return

    const duration = durationFromDB > 0 ? durationFromDB : (video ? Math.floor(video.duration || 0) : 0)
    const watchedSeconds = Math.min(rawTime, duration > 0 ? duration : rawTime)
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
    const currentVideo = videoRef.current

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
      
      // Khi unmount, lưu snapshot cuối cùng nếu đã từng có tương tác Play/Seek
      if (hasInteractedRef.current && !stopTrackingRef.current && canTrackProgress) {
        const rawTime = currentVideo ? Math.floor(currentVideo.currentTime) : lastKnownTimeRef.current
        if (Number.isFinite(rawTime) && rawTime >= 0) {
          const duration = durationFromDB > 0 ? durationFromDB : (currentVideo ? Math.floor(currentVideo.duration || 0) : 0)
          const watchedSeconds = Math.min(rawTime, duration > 0 ? duration : rawTime)
          const finalSnapshot = { lessonId, watchedSeconds }

          if (isSyncingRef.current) {
            // CÓ request đang in-flight: LƯU VÀO pendingSnapshotRef và GIỮ NGUYÊN!
            // KHÔNG ĐƯỢC XÓA! finally của request in-flight sẽ gửi nốt snapshot này đúng 1 lần duy nhất!
            pendingSnapshotRef.current = finalSnapshot
          } else {
            // KHÔNG CÓ request nào in-flight: Gửi ngay snapshot cuối cùng này
            pendingSnapshotRef.current = null
            executeSaveRef.current?.(finalSnapshot.lessonId, finalSnapshot.watchedSeconds)
          }
        }
      }
    }
  }, [lessonId, durationFromDB, canTrackProgress, scheduleSaveProgress, executeSave])

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      lastKnownTimeRef.current = Math.floor(videoRef.current.currentTime)
    }
  }

  const handlePlay = () => {
    hasInteractedRef.current = true
    isPlayingRef.current = true
    if (videoRef.current) {
      lastKnownTimeRef.current = Math.floor(videoRef.current.currentTime)
    }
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
    if (videoRef.current) {
      lastKnownTimeRef.current = Math.floor(videoRef.current.currentTime)
    }
    scheduleSaveProgress()
  }
  
  const handleSeeked = () => {
    if (isSeekingForResumeRef.current) {
      // Bỏ qua seek tự động từ resume khi loadedmetadata
      isSeekingForResumeRef.current = false
      return
    }
    hasInteractedRef.current = true
    if (videoRef.current) {
      lastKnownTimeRef.current = Math.floor(videoRef.current.currentTime)
    }
    scheduleSaveProgress()
  }
  
  const handleEnded = () => {
    isPlayingRef.current = false
    if (videoRef.current) {
      lastKnownTimeRef.current = Math.floor(videoRef.current.currentTime)
    }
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
        preload="auto"
        controls
        className="w-full h-full object-contain"
        onTimeUpdate={handleTimeUpdate}
        onPlay={handlePlay}
        onPause={handlePause}
        onSeeked={handleSeeked}
        onEnded={handleEnded}
      >
        Trình duyệt của bạn không hỗ trợ thẻ video.
      </video>
    </div>
  )
}
