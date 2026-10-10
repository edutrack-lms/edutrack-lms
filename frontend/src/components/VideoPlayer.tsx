import { useRef, useEffect, useState, useCallback } from "react"
import { api } from "@/lib/api"
import { AlertCircle } from "lucide-react"

interface VideoPlayerProps {
  lessonId: string
  url: string
  durationFromDB: number
  lastPosition?: number
  onProgressUpdate?: (lessonId: string, percent: number, completed: boolean, lastPosition: number) => void
}

export function VideoPlayer({ lessonId, url, durationFromDB, lastPosition = 0, onProgressUpdate }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  
  const isSyncingRef = useRef(false)
  const isPlayingRef = useRef(false)
  const pendingSaveRef = useRef(false)
  const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'error' | 'retrying'>('idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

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

  // Hàm gửi tiến độ lên Backend
  const saveProgress = useCallback(async () => {
    const video = videoRef.current
    if (!video) return

    // Nếu đang sync, đánh dấu pending để lưu sau khi xong
    if (isSyncingRef.current) {
      pendingSaveRef.current = true
      return
    }

    const currentTime = Math.floor(video.currentTime)
    // Clamp watchedSeconds trong khoảng [0, durationFromDB]
    const watchedSeconds = Math.min(Math.max(0, currentTime), durationFromDB > 0 ? durationFromDB : Math.floor(video.duration || 0))

    try {
      isSyncingRef.current = true
      setSyncState('syncing')
      
      const response = await api.post(`/lessons/${lessonId}/progress`, {
        watchedSeconds
        // Backend sẽ tự dùng videoAsset.duration để tính tổng, không cần gửi totalSeconds.
      })
      
      setSyncState('idle')
      setErrorMessage(null)
      
      if (response.data && onProgressUpdate) {
        onProgressUpdate(lessonId, response.data.percent, response.data.completed, response.data.lastPosition)
      }
    } catch (error: any) {
      console.error("Lỗi khi lưu tiến độ:", error)
      if (error.response?.status === 403) {
        setSyncState('error')
        setErrorMessage("Bạn không có quyền lưu tiến độ bài học này.")
        pendingSaveRef.current = false // Lỗi quyền thì không thử lại
      } else if (!error.response || error.response?.status >= 500) {
        // Lỗi mạng hoặc server lỗi -> lên lịch thử lại
        setSyncState('retrying')
        setErrorMessage("Mất kết nối mạng. Đang thử lại...")
        pendingSaveRef.current = true
        
        if (!retryTimeoutRef.current) {
          retryTimeoutRef.current = setTimeout(() => {
            retryTimeoutRef.current = null
            saveProgress()
          }, 5000)
        }
      }
    } finally {
      isSyncingRef.current = false
      // Nếu có yêu cầu lưu bị dồn lại trong lúc đang sync (ví dụ: user bấm pause), thực hiện lưu ngay.
      if (pendingSaveRef.current && syncState !== 'retrying') {
        pendingSaveRef.current = false
        saveProgress()
      }
    }
  }, [lessonId, durationFromDB, onProgressUpdate, syncState])

  // 2. Vòng đời đồng bộ Progress (setInterval & Unmount)
  useEffect(() => {
    const intervalId = setInterval(() => {
      if (isPlayingRef.current) {
        saveProgress()
      }
    }, 10000)

    return () => {
      clearInterval(intervalId)
      if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current)
      saveProgress()
    }
  }, [saveProgress])

  const handlePlay = () => {
    isPlayingRef.current = true
    if (syncState === 'retrying') {
      saveProgress() // Kích hoạt lại ngay nếu đang lỗi mạng
    }
  }
  
  const handlePause = () => {
    isPlayingRef.current = false
    saveProgress()
  }
  
  const handleEnded = () => {
    isPlayingRef.current = false
    saveProgress()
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
