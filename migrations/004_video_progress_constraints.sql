-- ============================================================
-- Migration: 004_video_progress_constraints.sql
-- Issue: #97
-- Tác giả: Tú (Database/Auth/Security)
-- Mô tả: Thêm ràng buộc CHECK ở tầng DB làm lớp phòng thủ thứ 2 cho
--        Sprint 4 (Video Streaming & Progress Tracking). Logic chính
--        vẫn nằm ở tầng service (BE-PROGRESS-01); DB chỉ chặn dữ liệu
--        sai nếu service có lỗi.
--
--   1. video_assets.duration phải > 0
--   2. lesson_progress: completed = true thì percent phải >= 90
--
-- Không sửa 001/002/003. Chạy lại nhiều lần không lỗi (idempotent).
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_video_assets_duration_positive'
      AND conrelid = 'video_assets'::regclass
  ) THEN
    ALTER TABLE video_assets
      ADD CONSTRAINT chk_video_assets_duration_positive
      CHECK (duration > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_lesson_progress_completed_requires_90'
      AND conrelid = 'lesson_progress'::regclass
  ) THEN
    ALTER TABLE lesson_progress
      ADD CONSTRAINT chk_lesson_progress_completed_requires_90
      CHECK (NOT completed OR percent >= 90);
  END IF;
END
$$;

-- Lưu ý: nếu DB đã có dữ liệu cũ vi phạm (duration <= 0, hoặc
-- completed = true nhưng percent < 90), lệnh ADD CONSTRAINT sẽ báo lỗi.
-- Tìm dòng vi phạm bằng:
--   SELECT id, duration FROM video_assets WHERE duration <= 0;
--   SELECT id, percent, completed FROM lesson_progress
--     WHERE completed AND percent < 90;
