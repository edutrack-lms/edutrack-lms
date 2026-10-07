# ĐẶC TẢ SỰ KIỆN PHÂN TÍCH VIDEO (VIDEO ANALYTICS EVENT TRACKING SCHEMA)

- Dự án: EduTrack LMS — Learning Management System & Video Course Analytics
- Tác giả: Trần Nguyễn Nhật Linh (M5 — Video Analytics Lead)
- Tài liệu tham chiếu: docs/SRS_Topic_16.md (Mục 14.1), docs/sprint3-contract-freeze.md, Sprint4_plan.md
- Mã nhiệm vụ: PM-EVENT-01
- Phiên bản: 1.0.0 (Sprint 4 Baseline)

---

## 1. MỤC TIÊU VÀ NGUYÊN TẮC THIẾT KẾ

1. Mục tiêu:
   - Thiết lập chuẩn dữ liệu (event schema) thống nhất giữa Frontend (trình phát VideoPlayer) và Backend nhằm phục vụ việc phân tích hành vi học tập (Learning Analytics) theo Topic 16.
   - Thu thập đủ dữ liệu để tính toán các chỉ số trong Sprint 6 và Sprint 7: Thời gian xem thực tế (Watch Time), Tỷ lệ hoàn thành video (Video Completion Rate), và Điểm rơi người xem (Drop-off Point theo Mục 14.2 SRS).

2. Nguyên tắc triển khai tại Sprint 4:
   - Bất đồng bộ, không gây nghẽn (Non-blocking / Fire-and-forget): Việc gửi tracking không được làm giật, lag trình phát video của sinh viên.
   - Cơ chế Log-only: Tại Sprint 4, các sự kiện này được ghi nhận dưới dạng nhật ký có cấu trúc (structured log) tại backend để đối soát, chưa bắt buộc lưu đồng thời vào bảng quan hệ phức tạp watch_sessions nhằm giảm tải cho Database.
   - Tính nhất quán với Progress: Sự kiện video_completed được kích hoạt đồng bộ khi tiến độ bài học đạt ngưỡng hoàn thành >= 90% (theo quy tắc Sticky Completed).

---

## 2. CẤU TRÚC GÓI TIN CHUNG (BASE EVENT PAYLOAD)

Tất cả các sự kiện tương tác video đều phải chứa đầy đủ các trường dữ liệu tiêu chuẩn sau:

| Trường dữ liệu | Kiểu dữ liệu | Bắt buộc | Mô tả |
| :--- | :--- | :---: | :--- |
| eventId | string (UUIDv4) | Có | Mã định danh duy nhất của từng lượt bắn sự kiện |
| eventName | string (enum) | Có | Tên sự kiện: video_started, video_progress_updated, video_paused, video_resumed, video_completed |
| studentId | string | Có | Mã định danh sinh viên lấy từ JWT claims |
| courseId | string | Có | Mã định danh khóa học |
| lessonId | string | Có | Mã định danh bài học |
| videoAssetId | string | Có | Mã định danh tài sản video lấy từ bảng video_assets |
| currentTime | integer / float | Có | Vị trí hiện tại của đầu phát video (tính bằng giây) |
| duration | integer / float | Có | Tổng thời lượng của video (tính bằng giây) |
| playbackRate | float | Không | Tốc độ phát video tại thời điểm bắn sự kiện (1.0, 1.25, 1.5, 2.0). Mặc định 1.0 |
| timestamp | string (ISO 8601) | Có | Thời gian xảy ra sự kiện tại máy khách (UTC format: YYYY-MM-DDTHH:mm:ss.sssZ) |

---

## 3. CHI TIẾT 5 SỰ KIỆN TƯƠNG TÁC VIDEO (CORE VIDEO EVENTS)

### 3.1. Sự kiện `video_started`

- Thời điểm kích hoạt: Kích hoạt khi sinh viên bấm nút Play lần đầu tiên, hoặc video bắt đầu tự động phát sau khi nạp trang bài học.
- Mục đích: Đánh dấu bắt đầu một phiên học tập mới, nhận diện phiên xem từ đầu hay tiếp tục (Resume).
- Trường mở rộng (Context properties):
  - isResume: boolean (true nếu vị trí bắt đầu > 5 giây do tua từ lastPosition cũ, ngược lại false).
  - initialPosition: float (vị trí giây bắt đầu phát).

- Ví dụ Payload JSON:

```JSON
{
  "eventId": "evt_a1b2c3d4-e5f6-7890-abcd-111111111111",
  "eventName": "video_started",
  "studentId": "usr_std_001",
  "courseId": "crs_web_101",
  "lessonId": "lsn_intro_01",
  "videoAssetId": "vid_asset_999",
  "currentTime": 120.0,
  "duration": 600.0,
  "playbackRate": 1.0,
  "timestamp": "2026-10-05T12:00:00.000Z",
  "metadata": {
    "isResume": true,
    "initialPosition": 120.0
  }
}
```

---

### 3.2. Sự kiện `video_progress_updated`

- Thời điểm kích hoạt: Tự động bắn định kỳ mỗi 10 giây (theo FR-10) khi video đang ở trạng thái phát (playing).
- Mục đích: Cung cấp chuỗi nhịp tim (heartbeat) để tính toán tổng thời lượng xem thực tế (Watch Time) và vẽ biểu đồ mật độ người xem.
- Trường mở rộng (Context properties):
  - watchedSeconds: float (tổng số giây đã tích lũy trong phiên hiện tại).
  - percent: float (tỷ lệ phần trăm tính theo currentTime / duration * 100).

- Ví dụ Payload JSON:

```JSON
{
  "eventId": "evt_a1b2c3d4-e5f6-7890-abcd-222222222222",
  "eventName": "video_progress_updated",
  "studentId": "usr_std_001",
  "courseId": "crs_web_101",
  "lessonId": "lsn_intro_01",
  "videoAssetId": "vid_asset_999",
  "currentTime": 130.0,
  "duration": 600.0,
  "playbackRate": 1.0,
  "timestamp": "2026-10-05T12:00:10.000Z",
  "metadata": {
    "watchedSeconds": 130.0,
    "percent": 21.67
  }
}
```

---

### 3.3. Sự kiện `video_paused`

- Thời điểm kích hoạt: Kích hoạt khi sinh viên bấm nút Tạm dừng (Pause), hoặc khi trình phát bị dừng do mất mạng, hoặc sinh viên chuyển tab trình duyệt.
- Mục đích: Xác định điểm rơi hoặc thời điểm học viên ngừng tiếp thu, phân biệt thời gian xem thật với thời gian treo máy.
- Trường mở rộng (Context properties):
  - pauseReason: string ("user_action" | "window_blur" | "buffering").

- Ví dụ Payload JSON:

```JSON
{
  "eventId": "evt_a1b2c3d4-e5f6-7890-abcd-333333333333",
  "eventName": "video_paused",
  "studentId": "usr_std_001",
  "courseId": "crs_web_101",
  "lessonId": "lsn_intro_01",
  "videoAssetId": "vid_asset_999",
  "currentTime": 245.5,
  "duration": 600.0,
  "playbackRate": 1.0,
  "timestamp": "2026-10-05T12:02:15.000Z",
  "metadata": {
    "pauseReason": "user_action"
  }
}
```

---

### 3.4. Sự kiện `video_resumed`

- Thời điểm kích hoạt: Kích hoạt khi sinh viên bấm Play để tiếp tục xem sau khi đang tạm dừng.
- Mục đích: Nối lại phiên học tập, đo đạc khoảng thời gian học viên đã tạm dừng (idle time).
- Trường mở rộng (Context properties):
  - pausedDurationSeconds: float (thời gian video đã bị tạm dừng trước khi phát tiếp).

- Ví dụ Payload JSON:

```JSON
{
  "eventId": "evt_a1b2c3d4-e5f6-7890-abcd-444444444444",
  "eventName": "video_resumed",
  "studentId": "usr_std_001",
  "courseId": "crs_web_101",
  "lessonId": "lsn_intro_01",
  "videoAssetId": "vid_asset_999",
  "currentTime": 245.5,
  "duration": 600.0,
  "playbackRate": 1.0,
  "timestamp": "2026-10-05T12:02:45.000Z",
  "metadata": {
    "pausedDurationSeconds": 30.0
  }
}
```

---

### 3.5. Sự kiện `video_completed`

- Thời điểm kích hoạt: Kích hoạt ngay khi currentTime đạt ngưỡng >= 90% tổng thời lượng video (currentTime >= duration * 0.90, ví dụ 540s / 600s theo đặc tả FR-10).
- Mục đích: Ghi nhận sinh viên đã học xong nội dung bài học video, kích hoạt cập nhật trạng thái LessonProgress sang completed = true.
- Quy tắc bất biến (Sticky rule): Sự kiện này chỉ cần kích hoạt 1 lần duy nhất trên mỗi cặp (studentId, lessonId). Sau khi đã completed, các lần xem lại hoặc tua ngược không làm mất trạng thái này.
- Trường mở rộng (Context properties):
  - thresholdRatio: float (ngưỡng quy định, cố định: 0.90).
  - isSticky: boolean (cố định: true).

- Ví dụ Payload JSON:

```JSON
{
  "eventId": "evt_a1b2c3d4-e5f6-7890-abcd-555555555555",
  "eventName": "video_completed",
  "studentId": "usr_std_001",
  "courseId": "crs_web_101",
  "lessonId": "lsn_intro_01",
  "videoAssetId": "vid_asset_999",
  "currentTime": 541.0,
  "duration": 600.0,
  "playbackRate": 1.0,
  "timestamp": "2026-10-05T12:08:00.000Z",
  "metadata": {
    "thresholdRatio": 0.90,
    "isSticky": true
  }
}
```

---

## 4. QUY TẮC RÀNG BUỘC VÀ TÍNH HỢP LỆ (DATA INTEGRITY & VALIDATION)

1. Ràng buộc thời gian hợp lệ:
   - 0 <= currentTime <= duration.
   - Nếu client gửi dữ liệu dị thường (currentTime > duration), Backend phải từ chối xử lý, không ghi nhận tiến độ và ghi log cảnh báo (đúng luồng ngoại lệ FR-10).

2. Quan hệ định danh (Ownership & Enrollment):
   - studentId gửi lên bắt buộc phải khớp với định danh trong JWT Bearer Token.
   - Sinh viên bắt buộc phải có trạng thái enrollment = "active" đối với courseId tương ứng (BR-02).

3. Xử lý lỗi kết nối mạng tại Client:
   - Nếu gặp sự cố mất kết nối mạng khi gửi sự kiện định kỳ (video_progress_updated), trình duyệt lưu tạm giá trị currentTime gần nhất và thử gửi lại khi có mạng, đảm bảo không làm gián đoạn luồng video đang đệm sẵn.

---

## 5. ÁNH XẠ CHỈ SỐ ANALYTICS CHO SPRINT 6 & 7

Tài liệu này là nền tảng để triển khai các công thức tính toán tại Mục 14.2 SRS:

- Watch Time = Tổng thời gian tích lũy giữa video_started/video_resumed và video_paused/video_completed.
- Video Completion Rate = (Tổng số sinh viên có sự kiện video_completed / Tổng sinh viên enroll) * 100%.
- Drop-off Point = Tập hợp phân bố các giá trị currentTime tại sự kiện video_paused lần cuối của mỗi phiên học tập để tìm mốc thời gian có tỷ lệ dừng video cao nhất.
