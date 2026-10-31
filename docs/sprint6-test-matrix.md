# MA TRẬN KIỂM THỬ SPRINT 6 (TEST MATRIX) — EduTrack LMS

| Mục | Nội dung |
|---|---|
| **Dự án** | EduTrack LMS (Topic 16) |
| **Sprint** | Sprint 6 — Nền tảng Analytics, Watch Time tối thiểu, Khung biểu đồ Dashboard, AnalyticsSnapshot & Audit Log |
| **Checkpoint mục tiêu** | C6 — Analytics Dashboard cơ bản chạy đúng dữ liệu thật |
| **Mốc code cơ sở (Baseline)** | `main` @ `1fadaa9cd446b41acee59742d223c5aaf0d03db6` (sau merge #136) |
| **Căn cứ kỹ thuật** | `docs/sprint6-backend-contract.md` (PR #139), `docs/backlog.md` (PR #138, đã merge), PR DB #142 (đã merge, thay #140), `docs/openapi-spec.yaml` |
| **Người phụ trách QA** | Nguyễn Hữu Tài (`@tai194206` — M4 QA/DevOps) |
| **Phạm vi Issue / Task** | Refs `#13` (FE-ANALYTICS-01), `#40` (DB-AUDIT-01 / PR #142), `#42` (PM-METRIC-01), `#138`, `#139`, `#141`, `BE-SNAPSHOT-01`, `QA-ANALYTICS-01` |
| **Trạng thái tài liệu** | **v1.3 — Khung thiết kế kiểm thử bám Contract Backend 29/10/2026 và `main` @ `ce7c895`** (Giữ rõ `READY`/`PENDING`, chưa gắn `PASS-CI`. #138 và #142 đã merge; còn chờ `#139` tích hợp, `#40` kiểm quyền/QA, `#42` expected, `#13` UI) |

---

## 1. QUY ƯỚC TRẠNG THÁI VÀ NGUYÊN TẮC KIỂM THỬ SPRINT 6

### 1.1 Phân tầng trạng thái Test Case
- `READY`: Đã chốt công thức và contract, sẵn sàng viết/chạy test trên DB test riêng.
- `PENDING #42`: Chờ 3 bộ dữ liệu mẫu và kết quả tính tay chính thức từ PO (Linh).
- `PENDING #40`: Chờ xác minh quyền runtime/operator trên DB test và chốt chính sách FOR SHARE/UPDATE(id) (Tú, Quân — migration 006 đã merge từ PR `#142`).
- `PENDING #13`: Chờ khung UI Dashboard và mã `data-testid` từ FE (An).
- `PASS-LOCAL`: Đã chạy pass trên môi trường PostgreSQL local / DB test cô lập (**không** thay thế CI hoặc bộ expected của PO).
- `PASS-CI`: Đã pass trên GitHub Actions CI gắn với commit SHA tích hợp cụ thể (**chỉ `PASS-CI` mới là bằng chứng nghiệm thu tự động**; CI xanh của PR tài liệu chỉ chạy regression hiện có, không chứng minh các case mới trong matrix đã được triển khai/chạy).

### 1.2 Kỷ luật kiểm thử bắt buộc
1. **Cô lập môi trường DB:** Tuyệt đối **không** trỏ auto test vào DB Neon dùng chung và không bật `CI=true` để ép test vào Neon. Toàn bộ suite ghi dữ liệu chạy trên DB test riêng đã áp đủ migrations (`001` → `006`).
2. **Không assert trên seed tĩnh:** Mọi test ghi dữ liệu (`POST`/`PUT`/`PATCH`/`DELETE`/capture) phải kiểm tra HTTP status/kết quả lệnh và trạng thái DB trước–sau đúng expected; thao tác ghi mới thay đổi đúng dữ liệu, còn `retry`/`no-op`/`frozen`/`rollback` giữ nguyên dữ liệu tương ứng (không ép các ca này phải đổi mới coi là đạt).
3. **Nguyên tắc đối chiếu Snapshot:** Đối chiếu giá trị Snapshot với trạng thái dữ liệu đúng tại thời điểm chụp (`current-state`), không bắt snapshot đã đóng băng (frozen) phải bằng API live sau khi dữ liệu đã thay đổi.
4. **Giới hạn thiết kế được chấp nhận:** Khi trình duyệt đóng đột ngột hoặc `start` chưa nhận ack từ server, thời gian xem có thể thiếu phần đầu/đuôi (không hứa hẹn `exactly-once`). Các log local không tính là bằng chứng `p95` hay load test. Không mở lại các bằng chứng Sprint 5 đã được nghiệm thu (`#33`, `#37`, `#116`).

---

## 2. BẢNG QUYẾT ĐỊNH KỸ THUẬT & ĐIỂM CHỜ ĐẦU VÀO

| Mã | Vấn đề | Các bên liên quan | Trạng thái | Quyết định đã chốt / Đầu vào chờ nhận |
|---|---|---|---|---|
| **Q1** | Công thức `Average Quiz Score` và `Pass Rate` | Linh (`#42`), Quân (`#139`) | `CLOSED` | Giữ theo **best stored score** của từng cặp `(student, quiz)` đã nộp (`submitted`), làm tròn 2 chữ số. `Pass Rate` xét đạt theo điểm thô trước làm tròn: `awarded_points * 100 >= total_points * 60` (`59.995%` hiển thị `60` vẫn trượt; `60.00%` đạt). My Courses của SV giữ `latestScore`. |
| **Q2** | Phạm vi `Watch Time`, `Completion Rate` và Biểu đồ trong Sprint 6 | Linh, Quân, Tú, An | `CLOSED` | - **Watch Time:** Triển khai pipeline tối thiểu (`POST/PUT watch-sessions`), chỉ cộng max counter hợp lệ của các phiên có instrumentation mới; không suy từ `lastPosition`/`maxPosition`/lịch sử cũ; chưa có phiên hợp lệ trả `null`.<br>- **Completion Rate:** Số SV hoàn thành **mọi** bài có `lessons.required = true` hiện tại / tổng enrollment có `enrollments.status IN ('active', 'completed')` (0 SV → `null`; có SV nhưng 0 bài `lessons.required = true` → `0`).<br>- **Biểu đồ:** 2 biểu đồ (phổ điểm, tiến độ module) chỉ dựng khung chờ chốt bins/series; Drop-off chuyên sâu và At-risk giữ ở Sprint 7. |
| **Q3** | Danh sách hành động ghi `Audit Log` (`#40`) | Linh, Quân, Tú | `CLOSED` | Chỉ ghi các hành động thành công có thật trên API hiện tại: `course.deleted` (`DELETE` course), `course.published` (`PATCH draft -> published`), `course.unpublished` (`PATCH published -> draft`). Ghi cùng transaction với mutation; lỗi ghi audit thì rollback mutation. |
| **Q4** | Cơ chế tạo và quy tắc bất biến của `AnalyticsSnapshot` (`#40`) | Quân, Tú | `CLOSED` | Chạy lệnh vận hành thủ công `npm run analytics:capture -- <courseId> <YYYY-MM-DD>` theo kỳ ngày Việt Nam (`Asia/Ho_Chi_Minh` `[00:00 D, 00:00 D+1)`). Ghi trọn 6 metrics trong 1 transaction; **bất biến (frozen)** ở lần thành công đầu tiên; gọi lại hoặc gọi đồng thời giữ nguyên `id`, `metric_value`, `created_at` cũ. |
| **Q5** | Ba bộ dữ liệu mẫu tính tay (`Cold-start`, `In-progress`, `Full benchmark`) | Linh (`#42`) | `PENDING #42` | _[Chờ Linh bàn giao bảng số liệu tính tay để điền vào Mục 9]_ |
| **Q6** | Migration `006` (PR `#142`, đã merge) và danh sách `data-testid` trên UI Analytics | Tú (`#40` / `#142`), Quân (`#139`), An (`#13`) | `PENDING #139 / #40 / #13` | _[Migration 006 đã merge từ `#142`. Còn chờ: (a) `#139` đồng bộ `main` mới và chạy CI trên head tích hợp; (b) Tú và Quân chốt chính sách FOR SHARE/UPDATE(id) và kiểm quyền trước rollout; (c) An xác nhận `data-testid` của UI hiện hành (`#143` hoặc `#144`, cần xác nhận)]_ |

---

## 3. NHÓM A — CÔNG THỨC METRICS & CA BIÊN (`ANA-FM-*` — Issue #42)

| ID | Tên kịch bản kiểm thử | Đầu vào / Điều kiện tiên quyết | Kết quả kỳ vọng (Expected — DB & `GET /api/v1/courses/{courseId}/analytics`) | Tầng test | Trạng thái |
|---|---|---|---|---|---|
| **ANA-FM-01** | Cold-start (`null` / `zero` khi chưa có học viên) | Khóa học mới tạo, `0` enrollment | `totalStudents = 0`, `submittedStudentQuizPairs = 0`, `averageScore = null`, `passRate = null`, `completionRate = null`, `totalWatchTime = null`, `items = []` | API / DB | `READY` |
| **ANA-FM-02** | Có học viên nhưng chưa nộp bài & khóa không có bài `lessons.required = true` | Có $N$ học viên `enrollments.status IN ('active', 'completed')`, `0` bài học có `lessons.required = true`, `0` bài nộp `submitted` (hoặc chỉ có attempt `in_progress`) | `totalStudents = N`, `submittedStudentQuizPairs = 0`, `averageScore = null`, `passRate = null`, `completionRate = 0`, `totalWatchTime = null` | API / DB | `READY` |
| **ANA-FM-03** | Phân biệt `bestScore` (Analytics) và `latestScore` (My Courses) | 1 SV nộp 3 attempts cho cùng 1 quiz: Lượt 1 = `40` (trượt), Lượt 2 = `90` (đạt), Lượt 3 = `50` (trượt); kèm 1 attempt đang `in_progress` | `/analytics` lấy `bestScore = 90`, tính cặp này là **đạt**; `/me/courses` hiển thị `latestScore = 50`. Attempt `in_progress` và học viên `dropped`/unenrolled không vào mẫu số | API / DB | `READY` |
| **ANA-FM-04** | Ca biên điểm thô `59.995%` (không đạt) so với đúng `60%` (đạt) | Quiz tổng `20000` điểm:<br>- Cặp A đạt `11999/20000` (`59.995%` → lưu `score = 60`, `passed = false`).<br>- Cặp B đạt `12000/20000` (`60%` → lưu `score = 60`, `passed = true`) | `passRate` xét `awarded_points * 100 >= total_points * 60`:<br>- Xét riêng Cặp A (`11999/20000`): lưu `score = 60` nhưng không đạt (`passed = false`, `passRate = 0`).<br>- Xét riêng Cặp B (`12000/20000`): lưu `score = 60` và đạt (`passed = true`, `passRate = 100`).<br>- Với hai cặp độc lập tương ứng cùng khóa: `submittedStudentQuizPairs = 2`, `averageScore = 60`, `passRate = 50` | API / DB | `READY` |
| **ANA-FM-04b** | Ca biên đúng `60%` (`12000/20000`) độc lập | Quiz tổng `20000` điểm, SV đạt đúng `12000` điểm thô (`60%`) | Lưu `score = 60`, `passed = true`; cặp này được tính vào tử số `passRate` | API / DB | `READY` |
| **ANA-FM-04c** | Đối chiếu gộp hai cặp độc lập `11999/20000` và `12000/20000` | Cặp 1: `11999/20000` (`score = 60`, `passed = false`); Cặp 2: `12000/20000` (`score = 60`, `passed = true`) | Cả hai cặp đều hiển thị điểm lưu DB là `60` nhưng chỉ 1 cặp đạt: `averageScore = 60`, `passRate = 50` | API / DB | `READY` |
| **ANA-FM-05** | `completionRate` theo `lessons.required` và `enrollments.status = 'completed'` lịch sử | Khóa có bài `lessons.required = true` và bài `lessons.required = false` (optional); SV A chỉ xong bài `lessons.required = false`; SV B có `enrollments.status = 'completed'` lịch sử nhưng chưa xong bài `lessons.required = true` mới thêm; SV C xong toàn bộ bài `lessons.required = true` hiện tại | Chỉ SV có `lesson_progress.completed = true` (sticky) trên **tất cả** bài `lessons.required = true` hiện tại (SV C) mới vào tử số; mẫu số là tổng học viên có `enrollments.status IN ('active', 'completed')` | API / DB | `READY` |
| **ANA-FM-06** | Nhiều học viên (ví dụ 103 SV), nhiều quiz và tách bạch phân trang `items` | Khóa có 103 học viên, nhiều quiz, gọi `/analytics?page=1&limit=20` và `?page=2&limit=20` | Headline metrics (`totalStudents`, `submittedStudentQuizPairs`, `averageScore`, `passRate`, `completionRate`, `totalWatchTime`) tính trên toàn khóa từ 1 SQL read view (không lấy trang `items` làm mẫu số cả lớp); `items` phân trang đúng `page`, `limit`, `total = 103` | API / DB | `READY` |

---

## 4. NHÓM B — PIPELINE WATCH TIME & PLAYER TRACKER (`ANA-WT-*`)

| ID | Tên kịch bản kiểm thử | Đầu vào / Thao tác | Kết quả kỳ vọng (Expected) | Tầng test | Trạng thái |
|---|---|---|---|---|---|
| **ANA-WT-01** | Tổng hợp binding JWT / lesson / asset & phân tách mã lỗi (`400`/`401`/`403`/`404`/`409`) | Gọi `POST /api/v1/lessons/{lessonId}/watch-sessions` hoặc `PUT .../{sessionId}` với các trường hợp không hợp lệ | `studentId` lấy từ JWT; quan hệ course/lesson/asset và `duration` đọc từ DB:<br>- Không token → `401`<br>- Chưa enroll hoặc `enrollments.status = 'dropped'` → `403`<br>- Video chưa `ready` (`video_assets.status != 'ready'`) → `400 INVALID_WATCH_SESSION`<br>- Course `draft` (`courses.status = 'draft'`) → `404`<br>- `sessionId` sai student/video hoặc đụng legacy session → `409`<br>- Trạng thái DB trước–sau giữ nguyên | API + DB | `READY` |
| **ANA-WT-01a** | Không có JWT token; hoặc gọi bằng tài khoản instructor; hoặc student chưa enroll / `enrollments.status = 'dropped'` | (1) Gọi `POST /api/v1/lessons/{lessonId}/watch-sessions` không kèm token → kỳ vọng `401`. (2) Gọi bằng token instructor → kỳ vọng `403 FORBIDDEN`. (3) Gọi bằng student chưa enroll hoặc `dropped` → kỳ vọng `403 FORBIDDEN`. | Mỗi nhánh: HTTP status và error code đúng; bảng `watch_sessions` không có bản ghi mới (kiểm bằng SQL trước–sau) | API / DB | `READY` |
| **ANA-WT-01b** | Video chưa `ready` (`400 INVALID_WATCH_SESSION`) | Gọi `POST` watch-sessions cho bài học có `video_assets.status != 'ready'` (ví dụ `processing`) | Trả `400 INVALID_WATCH_SESSION`; không tạo dòng mới trong `watch_sessions` | API / DB | `READY` |
| **ANA-WT-01c** | Course đang ở trạng thái `draft` (`404`) | Gọi `POST` watch-sessions cho bài học thuộc khóa học có `courses.status = 'draft'` | Trả `404`; không ghi DB | API / DB | `READY` |
| **ANA-WT-01d** | `sessionId` sai student/video hoặc trùng legacy session (`409`) | Gọi `POST` hoặc `PUT` với `sessionId` đã thuộc về student khác, video khác, hoặc dòng legacy (`tracking_started_at IS NULL`) | Trả `409`; không ghi đè hoặc chiếm quyền session trong DB | API / DB | `READY` |
| **ANA-WT-01e** | Giả mạo định danh trong body & chế độ preview của instructor | Truyền `studentId`/`courseId` giả trong body; hoặc instructor mở bài học ở chế độ preview | Server bỏ qua định danh giả trong body, luôn lấy `studentId` từ JWT và asset từ DB; preview của instructor không gửi tracking | API + FE Unit | `READY` |
| **ANA-WT-02** | Quy tắc `10 -> 20 -> 30` tính `30` trong cùng session & cộng nhiều session | Session 1 gửi chuỗi sample `10 -> 20 -> 30 -> 20 -> 30`; Session 2 của cùng SV (hoặc SV khác đang active) gửi `10` | Không cộng dồn heartbeat trong cùng session: Session 1 giữ `GREATEST = 30`. Tổng `totalWatchTime` giữa 2 session = `30 + 10 = 40` | API / DB | `READY` |
| **ANA-WT-03** | Loại trừ `pause`, `buffering`, `seek` và `playbackRate` | Player phát rồi `pause`, `waiting` (buffering), `seeking`, hoặc đổi tốc độ phát (`playbackRate = 2x`) | Chỉ đo wall-clock khi native `playing` sau khi server xác nhận start; không tính thời gian pause/buffer/seek; `playbackRate` không nhân thời gian xem | FE Unit + E2E | `READY` |
| **ANA-WT-04** | Retry idempotent, sample đến trễ/đồng thời và kiểm tra biên thời gian | Retry `POST` cùng `sessionId` + cùng student/video; gửi sample trễ/replay sau dấu mốc `ended = true`; gửi số âm, `currentTime > duration`, hoặc `sessionWatchSeconds` vượt elapsed server từ lúc start + dung sai `2s` | Retry `POST` trả `200` và giữ nguyên bản ghi session; sample hợp lệ đến trễ sau `ended` vẫn tăng `GREATEST`; các sample âm / vượt `duration` / vượt elapsed + `2s` bị từ chối (`400`) và giữ nguyên DB | API / Integration | `READY` |
| **ANA-WT-05** | Độc lập với `lesson_progress`, bảo toàn phiên legacy và giới hạn đóng trình duyệt | Gửi `watch-sessions` trên bài học chưa xong; trộn dữ liệu có sẵn dòng `watch_sessions` cũ (`counter = null`); đóng trình duyệt trước khi flush phần đuôi | Tracking không tự đánh dấu `lesson_progress.completed`, không đổi `last_position` resume. Phiên legacy giữ `counter = null` (không suy từ `started_at`/`ended_at`/`max_position`/`lastPosition`); nếu chỉ có phiên legacy thì `totalWatchTime = null`, có counter `= 0` thì trả `0` | API / DB | `READY` |

---

## 5. NHÓM C — ANALYTICS SNAPSHOT & MIGRATION 006 (`SNAP-*` — Issue #40 / PR #142)

| ID | Tên kịch bản kiểm thử | Đầu vào / Thao tác | Kết quả kỳ vọng (Expected) | Tầng test | Trạng thái |
|---|---|---|---|---|---|
| **SNAP-01** | Chụp Snapshot theo kỳ ngày Việt Nam (`Asia/Ho_Chi_Minh`) & Cold-start `null` | Chạy `npm run analytics:capture -- <courseId> 2026-10-29` cho khóa học cold-start và khóa học có dữ liệu | Ghi trọn bộ 6 metrics trong 1 transaction; biên kỳ ngày dân sự `Asia/Ho_Chi_Minh` `[00:00 ngày D, 00:00 ngày D+1)` (tương ứng `[2026-10-28T17:00:00Z, 2026-10-29T17:00:00Z)`), hai cột `TIMESTAMP` lưu nhãn local không offset `period_start = 2026-10-29 00:00:00`, `period_end = 2026-10-30 00:00:00`; `created_at` lưu `TIMESTAMPTZ` thời điểm ghi thực; metric chưa có dữ liệu lưu `metric_value = null` | DB / CLI | `READY` |
| **SNAP-02** | Bất biến (Frozen) khi chạy lại hoặc gọi đồng thời (Concurrent) | Chụp snapshot kỳ `2026-10-29` lần 1; sau đó dữ liệu live thay đổi (thêm bài nộp/watch time); chạy lại lệnh capture hoặc chạy song song nhiều runner cho cùng `(courseId, 2026-10-29)` | Dùng advisory lock + unique `(course_id, metric_type, period_start, period_end)`; đối chiếu DB trước–sau giữ nguyên `id`, `metric_value`, `created_at` của lần thành công đầu tiên, **không** `UPDATE` đè số mới. Dữ liệu muộn chỉ vào kỳ chụp tiếp theo | DB / Integration | `READY` |
| **SNAP-03** | Atomic Rollback khi lỗi & phát hiện `SNAPSHOT_CONFLICT` | Giả lập lỗi khi ghi 1 trong 6 metrics; hoặc trong DB có sẵn bộ snapshot partial/lệch metric từ dữ liệu cũ | Lỗi 1 metric thì rollback toàn bộ 6 metrics (trạng thái DB trước–sau giữ nguyên, không để bộ dở dang), sửa lỗi xong chạy lại được; trường hợp dữ liệu cũ lệch trả `SNAPSHOT_CONFLICT` (không tự xóa/sửa) | DB / Integration | `READY` |
| **SNAP-04** | Cascade khi xóa khóa học & Không sinh Audit Log giả | Xóa khóa học đã có snapshot; kiểm tra bảng `analytics_snapshots` và `audit_logs` | Snapshot của khóa học bị xóa theo FK cascade của migration `001`; bản thân lệnh chạy snapshot runner không ghi audit thao tác người dùng | DB / Integration | `READY` |

---

## 6. NHÓM D — AUDIT LOG (`AUD-*` — Issue #40)

| ID | Tên kịch bản kiểm thử | Đầu vào / Thao tác | Kết quả kỳ vọng (Expected) | Tầng test | Trạng thái |
|---|---|---|---|---|---|
| **AUD-01** | Ghi Audit Log khi chuyển trạng thái khóa học (`draft <-> published`) | Owner Instructor hoặc Admin gọi `PATCH` chuyển `draft -> published` và `published -> draft` | Mỗi lần chuyển trạng thái thành công sinh đúng `1` dòng `audit_logs` với `action = course.published` / `course.unpublished`, `resource_type = course`, `resource_id = courseId`, `actor_id` từ JWT | API + DB | `READY` |
| **AUD-02** | Ghi Audit Log khi xóa khóa học (`course.deleted`) & bảo toàn log sau khi xóa | Owner/Admin gọi `DELETE` khóa học (khi không bị khóa bởi lịch sử quiz) | Khóa học bị xóa khỏi bảng `courses`, nhưng dòng `audit_logs` (`action = course.deleted`, `resource_id = courseId`) vẫn tồn tại trong DB (do `resource_id` không gắn FK tới `courses`) | API + DB | `READY` |
| **AUD-03** | Không ghi Audit Log cho No-op, sửa title, hoặc request bị từ chối (`403`/`404`/`409`) | Gọi `PATCH` cùng trạng thái (`published -> published`), chỉ đổi `title`, giảng viên khác/học viên gọi (`403`), xóa khóa đã có attempt (`409 QUIZ_LOCKED`), hoặc `DELETE` lặp lại khóa đã xóa (`404`) | Đối chiếu DB trước–sau giữ nguyên: **không** sinh thêm bất kỳ bản ghi `audit_logs` nào; quy tắc `409 QUIZ_LOCKED` của Sprint 5 được giữ nguyên | API + DB | `READY` |
| **AUD-04** | Atomic Rollback khi ghi Audit Log bị lỗi & Không lộ thông tin nhạy cảm | Giả lập lỗi ghi bảng `audit_logs` trong lúc `PATCH` status hoặc `DELETE` course; kiểm tra nội dung các cột trong `audit_logs` | Nếu ghi audit lỗi thì rollback luôn thao tác `PATCH`/`DELETE` course (dữ liệu `courses` trong DB giữ nguyên); bảng `audit_logs` tuyệt đối không lưu raw body, password, token hay connection string | API + DB | `READY` |

---

## 7. NHÓM E — PHÂN QUYỀN API ANALYTICS & GIAO DIỆN DASHBOARD (`ANA-SEC-*`, `ANA-UI-*` — Issue #13)

| ID | Tên kịch bản kiểm thử | Đầu vào / Thao tác | Kết quả kỳ vọng (Expected) | Tầng test | Trạng thái |
|---|---|---|---|---|---|
| **ANA-SEC-01** | Kiểm soát truy cập `GET /api/v1/courses/{courseId}/analytics` | Gọi API với: không token (`401`), `student` (`403`), `instructor` khác không sở hữu khóa (`403`), `courseId` không tồn tại (`404`), owner `instructor` (`200`), `admin` (`200`) | Phản hồi đúng mã HTTP cho từng vai trò; `analytics-source.service.js` chỉ được gọi sau khi tầng HTTP đã xác thực owner/admin | API | `READY` |
| **ANA-UI-01** | Tách biệt 3 trạng thái: Loading Skeleton, Empty State và Error Banner | Mở trang Instructor Analytics ở 3 kịch bản: đang tải API, khóa học cold-start (`null`), và API trả lỗi (`500`/`403`) | Hiển thị rõ Loading Skeleton khi chờ; chỉ số `null` hiển thị `"Chưa có dữ liệu"`; lỗi API hiển thị Error Banner riêng (**tuyệt đối không hiển thị lỗi API thành trạng thái rỗng**) | Component / Playwright E2E | `PENDING #13` |
| **ANA-UI-02** | Hiển thị KPI Cards và khung 2 biểu đồ (Phổ điểm & Tiến độ module) | Mở trang Instructor Analytics của khóa học có dữ liệu thật | KPI Cards hiển thị khớp dữ liệu tại thời điểm đối chiếu; 2 biểu đồ hiển thị đúng khung giao diện chờ cấu hình chuỗi dữ liệu (series/bins) theo phạm vi Sprint 6 | Component / Playwright E2E | `PENDING #13` |

---

## 8. NHÓM F — KIỂM THỬ HỒI QUY SPRINT 5 & XÁC MINH QUYỀN/SCHEMA (`REG-S5-*`, `PERM-*`)

| ID | Hạng mục kiểm tra | Nội dung thực thi | Kỳ vọng (Expected) | Trạng thái |
|---|---|---|---|---|
| **REG-S5-01** | Regression Suite trên DB test riêng & GitHub Actions CI | Chạy toàn bộ test Backend (Quiz, ACID, Progress, Dashboard, Analytics foundation), Frontend (`node --test`, `tsc -b`, `vite build`) và Playwright E2E | Toàn bộ pass trên CI tại đúng SHA tích hợp, không làm gãy luồng Player 90%/sticky, lưu tiến độ và nộp bài Quiz | `READY` |
| **REG-S5-02** | Preflight Schema, Migration `006` và Runtime Permissions theo bản DB cuối (Issue `#40` / PR `#142` đã merge) | Phối hợp với Tú kiểm tra preflight dữ liệu trùng/lệch trước migration; áp Migration `006` từ `#142` trên DB test và kiểm tra quyền role runtime, operator, cùng các ca PERM-COL-01 và PERM-MEM-01 bên dưới | Migration chạy sạch và idempotent; role runtime có `SELECT/INSERT/UPDATE watch_sessions`, `INSERT audit_logs` (không `UPDATE/DELETE` audit), `SELECT` nguồn analytics; operator snapshot có `SELECT/INSERT analytics_snapshots` (không `UPDATE/DELETE` snapshot) | `PENDING #40` |
| **PERM-COL-01** | Quyền cấp theo cột (Column-level privileges), tách hai pha | **Pha A — Baseline (quyền đúng):** với quyền đúng theo thiết kế, thử `UPDATE(action)` trên `audit_logs` (runtime), `UPDATE(metric_value)` trên `analytics_snapshots` (operator) và `UPDATE` ngoài cột `id` trên `courses` (operator) đều bị từ chối; checker phải PASS.<br>**Pha B — Cấp sai cố ý (chỉ trên DB test):** `GRANT UPDATE(action)` trên `audit_logs` cho runtime, hoặc `GRANT UPDATE(metric_value)` trên `analytics_snapshots` cho operator; xác nhận lệnh UPDATE thực thi được; checker phải báo `FAIL` và chỉ ra quyền cấp theo cột (qua `information_schema.column_privileges`). Sau đó `REVOKE` và chạy lại Pha A để xác nhận trở về baseline. | Pha A: `42501` và checker PASS. Pha B: UPDATE thành công trên DB test, checker `FAIL`. Không suy ra rằng PostgreSQL luôn từ chối UPDATE sau khi cấp sai, hay checker đã kiểm mọi tổ hợp role/bảng; mỗi cặp (runtime–`audit_logs`, operator–`analytics_snapshots`) được kiểm riêng theo checker của `#142` | `PENDING #40` |
| **PERM-MEM-01** | Kiểm tra kế thừa role, `NOINHERIT` và quyền từ `PUBLIC` (`pg_auth_members`) | Kiểm tra trường hợp runtime role là member của role có quyền cao hơn (kể cả qua chuỗi kế thừa nhiều cấp hoặc `NOINHERIT` / `SET ROLE`) hoặc bảng bị cấp quyền `UPDATE`/`DELETE` cho `PUBLIC` | Không cấp owner/superuser, không có membership vào role có quyền ghi/xóa trái phép và không lộ quyền qua `PUBLIC`; checker phải phát hiện và báo `FAIL` | `PENDING #40` |

---

## 9. BẢNG ĐỐI CHIẾU 3 BỘ DỮ LIỆU MẪU (`PM-METRIC-01` — Điền khi nhận từ Linh)

> **Lưu ý đối chiếu:** So sánh kết quả giữa **Bảng tính tay của Linh (Expected)** ↔ **DB Query** ↔ **API `/analytics`** ↔ **Snapshot (tại thời điểm capture)** ↔ **UI Dashboard**.

| Bộ dữ liệu | `totalStudents` | `submittedStudentQuizPairs` | `averageScore` | `passRate` | `completionRate` | `totalWatchTime` | Trạng thái đối chiếu |
|---|---|---|---|---|---|---|---|
| **Bộ 1: Cold-start (Chưa có hoạt động)** | _[Chờ #42]_ | `0` | `null` | `null` | _[Chờ #42]_ | `null` | `PENDING #42` |
| **Bộ 2: In-progress (Đang học dở dang)** | _[Chờ #42]_ | _[Chờ #42]_ | _[Chờ #42]_ | _[Chờ #42]_ | _[Chờ #42]_ | _[Chờ #42]_ | `PENDING #42` |
| **Bộ 3: Full benchmark (Nhiều SV / Nhiều Quiz)** | _[Chờ #42]_ | _[Chờ #42]_ | _[Chờ #42]_ | _[Chờ #42]_ | _[Chờ #42]_ | _[Chờ #42]_ | `PENDING #42` |