import { useRef, useEffect, useState, useCallback } from "react"
import { api } from "@/lib/api"
import { AlertCircle } from "lucide-react"

interface VideoPlayerProps {
  lessonId: string
  url: string
  lastPosition?: number
  onProgressUpdate?: (percent: number, completed: boolean) => void
}

export function VideoPlayer({ lessonId, url, lastPosition = 0, onProgressUpdate }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  
  // Ref để tránh closure cũ trong setInterval và chặn request chồng chéo
  const isSyncingRef = useRef(false)
  const isPlayingRef = useRef(false)
  
  const [syncError, setSyncError] = useState<string | null>(null)

  // 1. Logic Resume (Xem tiếp theo UI-04/AC-04)
  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const handleLoadedMetadata = () => {
      // Chỉ tua nếu lastPosition hợp lệ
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
    if (!video || isSyncingRef.current) return

    // Theo Sprint 4 Contract: watchedSeconds dùng chung cho percent & lastPosition.
    // Đảm bảo 0 <= watchedSeconds <= totalSeconds (Bảo vệ lỗi 400)
    const currentTime = Math.floor(video.currentTime)
    const duration = Math.floor(video.duration || 0)
    
    if (duration <= 0) return
    
    const watchedSeconds = Math.min(Math.max(0, currentTime), duration)
    const totalSeconds = duration

    try {
      isSyncingRef.current = true
      const response = await api.post(`/lessons/${lessonId}/progress`, {
        watchedSeconds,
        totalSeconds
      })
      
      setSyncError(null) // Xóa lỗi nếu thành công
      
      // Cập nhật UI từ response BE (BE đảm bảo percent/completed không bị giảm khi tua ngược)
      if (response.data && onProgressUpdate) {
        onProgressUpdate(response.data.percent, response.data.completed)
      }
    } catch (error: any) {
      console.error("Lỗi khi lưu tiến độ:", error)
      // Xử lý lỗi (Mất mạng, 403, v.v...)
      if (error.response?.status === 403) {
        setSyncError("Bạn không có quyền lưu tiến độ bài học này.")
      } else if (!error.response) {
        setSyncError("Mất kết nối mạng. Đang thử lại...")
      }
      // 401 sẽ do Axios Interceptor xử lý tự động.
    } finally {
      isSyncingRef.current = false
    }
  }, [lessonId, onProgressUpdate])

  // 2. Vòng đời đồng bộ Progress (setInterval & Unmount)
  useEffect(() => {
    const intervalId = setInterval(() => {
      if (isPlayingRef.current) {
        saveProgress()
      }
    }, 10000) // 10 giây lưu 1 lần

    // Dọn dẹp và gửi tiến độ lần cuối khi rời trang (Unmount)
    return () => {
      clearInterval(intervalId)
      saveProgress()
    }
  }, [saveProgress])

  const handlePlay = () => {
    isPlayingRef.current = true
  }
  
  const handlePause = () => {
    isPlayingRef.current = false
    saveProgress() // Lưu ngay khi user bấm Pause
  }
  
  const handleEnded = () => {
    isPlayingRef.current = false
    saveProgress() // Lưu ngay khi kết thúc
  }

  return (
    <div className="w-full bg-black aspect-video relative flex items-center justify-center">
      {syncError && (
        <div className="absolute top-2 right-2 bg-red-500/90 text-white text-xs px-3 py-1.5 rounded-md flex items-center gap-2 z-10">
          <AlertCircle className="w-4 h-4" />
          {syncError}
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

