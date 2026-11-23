# ĐẶC TẢ SỰ KIỆN PHÂN TÍCH VIDEO (VIDEO ANALYTICS EVENT TRACKING SCHEMA)

> **Thiết kế Sprint 7 (Quân, 08/11/2026):** [contract §4](sprint7-contract.md) chốt position-session metrics và Drop-off **proxy** từ max_position; đây không phải thời điểm thoát thật và có thể chịu seek/phiên chưa kết thúc. Những câu diễn giải “dừng video/thoát” trong phần đề xuất cũ bên dưới phải được đọc với giới hạn này. Giữ nguyên Watch Session protocol Sprint 6; chưa triển khai full event transport, timeout lifecycle hoặc endpoint mới trong thay đổi tài liệu này.

- Dự án: EduTrack LMS — Learning Management System & Video Course Analytics
- Tác giả: Trần Nguyễn Nhật Linh (M5 — Video Analytics Lead)
- Tài liệu tham chiếu: docs/SRS_Topic_16.md (Mục 14.1), docs/sprint3-contract-freeze.md, Sprint4_plan.md
- Mã nhiệm vụ: PM-EVENT-01
- Phiên bản: 1.1.0 (Đã cập nhật theo Contract Review Sprint 4)

---

## Triển khai tối thiểu Sprint 6 (Quân chốt ngày 29/10/2026)

[Contract Backend Sprint 6](sprint6-backend-contract.md) và [OpenAPI](openapi-spec.yaml) bổ sung protocol session tối thiểu: POST start và PUT cumulative sample dưới `/lessons/{lessonId}/watch-sessions`. Đây là luồng lưu counter để có Watch Time thật từ Player; không phải API ingest đầy đủ năm event JSON dự kiến bên dưới. Không đổi request/structured log/hoàn thành của Progress. Session ID bắt buộc trong protocol mới, identity lấy từ xác thực và video/duration lấy từ DB.

Counter đo wall-clock khi video thực sự playing sau khi start được server xác nhận; loại pause/buffering/seeking, không nhân playbackRate. Retry/trễ lấy maximum counter theo session rồi cộng giữa session. Legacy counter/capture time không biết thì giữ null; tổng thời gian chỉ phản ánh các phiên instrumented đã nhận, không dựng lại lịch sử hoặc cam kết thu đủ đầu/đuôi phiên khi offline/đóng trình duyệt. Drop-off API/UI và full event transport vẫn chưa triển khai ở thay đổi này.

## 1. MỤC TIÊU VÀ NGUYÊN TẮC THIẾT KẾ

1. Mục tiêu:
   - Thiết lập chuẩn dữ liệu (event schema) thống nhất giữa Frontend (trình phát VideoPlayer) và Backend nhằm phục vụ việc phân tích hành vi học tập (Learning Analytics) theo Topic 16.
   - Thu thập đủ dữ liệu để tính toán các chỉ số trong Sprint 6 và Sprint 7: Thời gian xem thực tế (Watch Time), Tỷ lệ hoàn thành video (Video Completion Rate), và Điểm rơi người xem (Drop-off Point theo Mục 14.2 SRS).

2. Nguyên tắc triển khai tại Sprint 4:
   - Bất đồng bộ, không gây nghẽn (Non-blocking / Fire-and-forget): Việc gửi tracking không được làm giật, lag trình phát video của sinh viên.
  - Cơ chế Log-only: Tại Sprint 4, các sự kiện do Backend tự sinh được ghi nhận dưới dạng nhật ký có cấu trúc (structured log) tại backend để đối soát, chưa bắt buộc lưu đồng thời vào bảng quan hệ phức tạp watch_sessions nhằm giảm tải cho Database. Các Frontend events mới chỉ dừng ở mức schema thiết kế, chưa có cơ chế vận chuyển vào Backend trong Sprint 4.
  - Tính nhất quán với Progress: Sự kiện video_completed chỉ được ghi log sau khi Backend cập nhật thành công trạng thái `completed = true` khi tiến độ bài học đạt ngưỡng hoàn thành >= 90% (theo quy tắc Sticky Completed).
  - Phân định trách nhiệm (Sprint 4): Frontend chỉ gọi duy nhất API `POST /lessons/{lessonId}/progress`. Phần schema của các Frontend events (`video_started`, `video_paused`, `video_resumed`) chỉ là bản thiết kế cho Sprint sau; API tiếp nhận toàn bộ các event này chưa thuộc phạm vi Sprint 4. Hiện tại, các sự kiện `video_progress_updated` và `video_completed` do Backend tự sinh ra (ghi log) sau khi xử lý thành công API Progress.

---

## 2. CẤU TRÚC GÓI TIN CHUNG (BASE EVENT PAYLOAD - SPRINT SAU)

Đây là schema đầy đủ dự kiến cho các sprint sau, khi API tiếp nhận video events được triển khai. Các trường `sessionId`, `sessionWatchSeconds` và `timestamp` thời gian máy khách không thuộc contract của Progress API trong Sprint 4 và không được suy đoán từ request hiện tại.

Trong Sprint 4, Frontend chỉ gửi request Progress với dữ liệu thuộc contract đã thống nhất. Backend ghi log bằng dữ liệu có sẵn sau khi xử lý thành công request, sử dụng timestamp do server tạo; log Sprint 4 không bắt buộc có `sessionId` hoặc timestamp máy khách.

| Trường dữ liệu | Kiểu dữ liệu | Bắt buộc | Mô tả |
| :--- | :--- | :---: | :--- |
| eventId | string (UUIDv4) | Có | Mã định danh duy nhất của từng lượt bắn sự kiện |
| eventName | string (enum) | Có | Tên sự kiện: video_started, video_progress_updated, video_paused, video_resumed, video_completed |
| sessionId | string (UUID) | Không | Mã định danh phiên xem, dùng để liên kết các sự kiện phát sinh trong cùng một phiên |
| studentId | string | Có | Mã định danh sinh viên lấy từ JWT claims |
| courseId | string | Có | Mã định danh khóa học |
| lessonId | string | Có | Mã định danh bài học |
| videoAssetId | string | Có | Mã định danh tài sản video lấy từ bảng video_assets |
| currentTime | integer / float | Có | Vị trí hiện tại của đầu phát video (tính bằng giây) |
| duration | integer / float | Có | Tổng thời lượng của video (tính bằng giây) |
| playbackRate | float | Không | Tốc độ phát video tại thời điểm bắn sự kiện (1.0, 1.25, 1.5, 2.0). Mặc định 1.0 |
| timestamp | string (ISO 8601) | Không | Thời gian xảy ra sự kiện tại máy khách (UTC format: YYYY-MM-DDTHH:mm:ss.sssZ) |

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
  "eventId": "550e8400-e29b-41d4-a716-446655440000",
  "eventName": "video_started",
  "sessionId": "7b7e3f2a-6f1b-4b6e-9a1c-2d3e4f5a6b70",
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
  - sessionWatchSeconds: float (giá trị tích lũy số giây thực tế sinh viên ngồi xem trong phiên tại thời điểm phát event, không tính thời gian pause/buffering hay thời gian nhảy khi tua).
  - positionPercent: float (dùng công thức currentTime / duration * 100, phân biệt với percent cao nhất lưu trong DB).

- Ví dụ Payload JSON:

```JSON
{
  "eventId": "550e8400-e29b-41d4-a716-446655440001",
  "eventName": "video_progress_updated",
  "sessionId": "7b7e3f2a-6f1b-4b6e-9a1c-2d3e4f5a6b70",
  "studentId": "usr_std_001",
  "courseId": "crs_web_101",
  "lessonId": "lsn_intro_01",
  "videoAssetId": "vid_asset_999",
  "currentTime": 130.0,
  "duration": 600.0,
  "playbackRate": 1.0,
  "timestamp": "2026-10-05T12:00:10.000Z",
  "metadata": {
    "sessionWatchSeconds": 10.0,
    "positionPercent": 21.67
  }
}
```

---

### 3.3. Sự kiện `video_paused`

- Thời điểm kích hoạt: Chỉ kích hoạt khi trình phát thực sự chuyển sang trạng thái dừng (do user bấm hoặc buffer). Nếu user chuyển tab nhưng video vẫn đang chạy ngầm thì không phát sự kiện pause.
- Mục đích: Xác định điểm rơi hoặc thời điểm học viên ngừng tiếp thu, phân biệt thời gian xem thật với thời gian treo máy.
- Trường mở rộng (Context properties):
  - pauseReason: string ("user_action" | "buffering").

- Ví dụ Payload JSON:

```JSON
{
  "eventId": "550e8400-e29b-41d4-a716-446655440002",
  "eventName": "video_paused",
  "sessionId": "7b7e3f2a-6f1b-4b6e-9a1c-2d3e4f5a6b70",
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
  "eventId": "550e8400-e29b-41d4-a716-446655440003",
  "eventName": "video_resumed",
  "sessionId": "7b7e3f2a-6f1b-4b6e-9a1c-2d3e4f5a6b70",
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

- Thời điểm kích hoạt: Backend chỉ sinh ra event này sau khi đã cập nhật thành công trạng thái `completed = true` vào bảng LessonProgress thông qua API Progress, khi dữ liệu đạt ngưỡng >= 90% tổng thời lượng video (currentTime >= duration * 0.90, ví dụ 540s / 600s theo đặc tả FR-10). Nếu API thất bại hoặc bị từ chối thì không ghi nhận hoàn thành thành công.
- Mục đích: Là log sự kiện phản ánh kết quả nghiệp vụ do Backend tự động sinh ra, không phải là nguyên nhân tự cập nhật LessonProgress.
- Quy tắc bất biến (Sticky rule): Event chỉ được ghi nhận một lần khi Backend chuyển trạng thái từ `completed = false` sang `completed = true`. Cơ chế này dựa trên state đã lưu ở Backend, không dựa vào biến Frontend, để request lặp lại hoặc reload trang không tạo thêm lần chuyển trạng thái hoàn thành. Sprint 4 không cam kết cơ chế giao event exactly-once; yêu cầu bắt buộc là request lặp lại không tạo thêm lần chuyển trạng thái hoàn thành.
- Trường mở rộng (Context properties):
  - thresholdRatio: float (ngưỡng quy định, cố định: 0.90).
  - isSticky: boolean (cố định: true).

- Ví dụ Payload JSON:

```JSON
{
  "eventId": "550e8400-e29b-41d4-a716-446655440004",
  "eventName": "video_completed",
  "sessionId": "7b7e3f2a-6f1b-4b6e-9a1c-2d3e4f5a6b70",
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
  - 0 <= currentTime <= duration, trong đó `duration` dùng để validation phải là giá trị chuẩn lấy từ `video_assets.duration` trên Database, không phải giá trị client gửi.
   - Nếu client gửi dữ liệu dị thường (currentTime > duration), Backend phải từ chối xử lý, không ghi nhận tiến độ và ghi log cảnh báo (đúng luồng ngoại lệ FR-10).

2. Quan hệ định danh (Ownership & Enrollment):
    - Backend phải lấy `studentId` từ JWT Bearer Token đã xác thực; mọi `studentId` do Client gửi lên chỉ mang tính chất tham khảo (observational), không được dùng làm nguồn quyết định. Backend phải đối chiếu quan hệ lesson -> module -> course và bảo đảm `videoAssetId` thuộc lesson tương ứng.
    - `duration` dùng để kiểm tra và tính tiến độ phải được lấy từ trường `video_assets.duration` trên Database. `courseId`, `lessonId`, `videoAssetId` và `duration` do Client gửi lên chỉ mang tính chất tham khảo (observational), không được dùng làm nguồn quyết định.
   - Sinh viên bắt buộc phải có trạng thái enrollment = "active" hoặc "completed" đối với courseId tương ứng (BR-02).

3. Xử lý lỗi kết nối mạng tại Client:
  - Nếu gặp sự cố mất kết nối mạng khi gửi request Progress trong Sprint 4, trình duyệt lưu tạm dữ liệu Progress gần nhất và thử gửi lại request Progress khi có mạng, đảm bảo không làm gián đoạn luồng video đang đệm sẵn. Event `video_progress_updated` do Backend sinh ra sau khi xử lý request thành công, không phải request được retry riêng từ Client.

---

## 5. ÁNH XẠ CHỈ SỐ ANALYTICS CHO SPRINT 6 & 7

Tài liệu này là nền tảng để triển khai các công thức tính toán tại Mục 14.2 SRS. `sessionId` là mã định danh duy nhất cho một phiên xem của một sinh viên đối với một video; mọi event phát sinh trong cùng phiên phải mang cùng `sessionId` để liên kết và phân tích. Việc lưu trữ `WatchSession` là phạm vi của Sprint 6/7, không bắt buộc triển khai trong Sprint 4.

- Watch Time = Với mỗi `sessionId`, lấy giá trị `sessionWatchSeconds` tích lũy cuối cùng hoặc cao nhất hợp lệ trong phiên, sau đó cộng các giá trị đó giữa các phiên. Không cộng tất cả heartbeat trong cùng phiên (ví dụ 10 -> 20 -> 30 giây được tính là 30 giây). Nếu bị mất event cuối, kết quả có thể thiếu phần thời gian xem cuối phiên; không dùng event `video_completed` làm mốc kết thúc vì sinh viên có thể tiếp tục xem sau khi đạt ngưỡng 90%.
- Video Completion Rate = (Số lượt xem đạt ngưỡng 90% / Tổng số lượt xem) * 100%, đúng theo định nghĩa tại SRS.
- Drop-off Point = Trong Sprint 7, được triển khai dưới dạng **Drop-off Proxy (Điểm rơi ước tính theo vị trí tối đa)** dựa trên phân bố `max_position` của các phiên có mẫu vị trí hợp lệ trong 9 khoảng dưới 90% (với quy tắc giải quyết đồng hạng ưu tiên chọn khoảng thời gian sớm hơn). Lưu ý: Đây là chỉ số ước tính vị trí cao nhất đầu phát đạt tới, không phải mốc thời gian thoát thực tế (exit time) và không phải đường cong duy trì người học (retention curve).
