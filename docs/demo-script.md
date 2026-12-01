# KỊCH BẢN DEMO TRỰC TIẾP (LIVE DEMO SCRIPT) — EDUTRACK LMS

- **Release SHA / Image Digest:** `[Placeholder: Điền Release SHA & Image Digest sau cổng Q08/Q12]`
- **Origin & Project/Volume:** `[Placeholder: Điền URL Origin, tên Docker project/volume theo docs/sprint7-local-compose.md hoặc runbook #51]`
- **Người vận hành máy chính (Mac):** **Nguyễn Minh Quân** (cần diễn tập rehearsal trên máy Mac sau mốc Q08/T07).
- **Nguyên tắc:** Thao tác mượt mà theo 3 vai trò thật, không F12 sửa code, không tự tăng quyền qua `localStorage`. Giữ toàn bộ credentials ở kênh private; tuyệt đối không chạy lệnh seed/reset dataset freeze trên sân khấu.

---

## CHUẨN BỊ 2 KHÓA HỌC RIÊNG BIỆT (KHÔNG DÙNG CHUNG)
1. **Khóa học A — Fresh Course (`crs_demo_fresh`):** Khóa học đã có nội dung `ready` / `published` và tài khoản sinh viên mới (`std_demo_fresh`) dùng riêng cho thao tác tạo/publish/enroll/xem video/làm quiz.
2. **Khóa học B — Analytics Seeded Course (`crs_demo_analytics`):** Khóa học đã được seed sẵn học viên, tiến độ, bài nộp và phiên xem video kèm `expected` và `clock` cố định dùng riêng cho phần trình bày Analytics và At-risk.

---

## LUỒNG 1: QUẢN TRỊ & HỆ THỐNG (Quân vận hành Mac, Tài/Tú thuyết minh — 2 phút)
1. **Khởi động & Kiểm tra sức khỏe hệ thống:**
   - Quân vận hành hệ thống bằng **lệnh launcher/runbook đã kiểm** (có truyền đầy đủ `S7_PRIVATE_DIR`, project/volume cố định theo `docs/sprint7-local-compose.md` / runbook #51; không chạy `docker-compose up --wait` trần thiếu biến môi trường).
   - Gọi `GET /health` trả về `200 OK` *(Lưu ý: đây chỉ là smoke check xác nhận container sống, **không** dùng thay thế bằng chứng nghiệm thu AC-11 hay CI/CD; chứng minh AC-11 và CI/CD dẫn theo bằng chứng từng scope riêng)*.
2. **Chứng minh Feature Flag & Cô lập luồng lõi:**
   - Ghi nhận trạng thái cấu hình trước khi demo.
   - Tắt cờ `ADVANCED_ANALYTICS_ENABLED=false`: gọi thử endpoint nâng cao trả về `503 ADVANCED_ANALYTICS_DISABLED` nhẹ nhàng, trong khi luồng xem video và nộp quiz lõi vẫn hoạt động bình thường.
   - Bật lại cờ `ADVANCED_ANALYTICS_ENABLED=true`, xác nhận hệ thống quay về đúng trạng thái freeze ban đầu.

---

## LUỒNG 2: GIẢNG VIÊN SOẠN NỘI DUNG & PHÂN TÍCH LỚP (Quân/An thao tác, Linh thuyết minh — 4 phút)
1. Đăng nhập tài khoản **Instructor** (lấy từ file credentials private).
2. **Phần 2A — Tạo & Publish Course (trên `crs_demo_fresh`):**
   - Vào Content Editor, tạo thử hoặc mở một khóa `DRAFT`, chứng minh khóa `DRAFT` không xuất hiện trên danh mục tìm kiếm công khai (`BR-01`).
   - Bấm **Publish** để khóa học sẵn sàng cho sinh viên ở Luồng 3.
3. **Phần 2B — Phân tích Analytics & Cảnh báo (chuyển sang `crs_demo_analytics` đã có dữ liệu):**
   - Mở Dashboard của `crs_demo_analytics` (UI-08 / UI-10):
     - Trình bày **6 thẻ KPI Cards** (Tổng học viên, Completion Rate, Total Watch Time, Số cặp quiz, Average Score, Pass Rate) khớp với expected/clock đã chốt.
     - Chỉ ra **Biểu đồ tiến độ Module** và **Phổ điểm 5 bins** (Chart.js).
     - Mở **Bảng Video & Quiz:** Giải thích `hardestQuestion` và **Drop-off Proxy** (nhấn mạnh tooltip cảnh báo ảnh hưởng bởi seek/open sessions).
   - Mở **Tab Cảnh báo học viên (At-risk):**
     - Chỉ ra thẻ `Summary` giữ nguyên tổng cohort khi chuyển bộ lọc (`ALL` / `HIGH_RISK` / `MODERATE_RISK` / `ON_TRACK`).
     - Giải thích sinh viên cờ đỏ (`> 7 ngày không tiến độ video` VÀ `Quiz TB < 50%`) và sinh viên hưởng ân hạn 7 ngày đầu.
   - Co kéo trình duyệt về kích thước Mobile `375px` chứng minh giao diện Responsive không tràn ngang.

---

## LUỒNG 3: SINH VIÊN HỌC TẬP & THI TRẮC NGHIỆM (Quân/An thao tác & thuyết minh — 4 phút)
1. Đăng nhập tài khoản **Student** mới (`std_demo_fresh`).
2. **Đăng ký khóa học $\le 3$ click (`NFR-12`):** Tìm khóa `crs_demo_fresh` vừa publish ở Luồng 2A, xem Course Detail (nội dung đang bị khóa do chưa enroll - `BR-02`), bấm **Enroll** $\rightarrow$ Mở khóa bài giảng.
3. **Xem Video & Resume (`FR-10`):**
   - Mở Video Player, phát và tua video đến một vị trí bất kỳ. **Chờ request `POST /api/v1/lessons/{id}/progress` trả về HTTP `200 OK`** rồi mới reload lại trang $\rightarrow$ Video tự động Resume đúng `lastPosition`.
   - Tua video vượt qua ngưỡng **90%** (chờ POST 200 OK) $\rightarrow$ Bài học nhảy sang `Completed`; tua ngược lại về 10% (chờ POST 200 OK) $\rightarrow$ Trạng thái `Completed` vẫn được bảo toàn (**Sticky Completed**).
4. **Làm Quiz Engine (`FR-11..13`):**
   - Giao diện **không có đồng hồ đếm ngược**. Trả lời câu Single choice và Multiple choice (all-or-nothing).
   - Nộp bài trượt (điểm thô `< 60%`) khi **vẫn còn lượt làm bài** (`remainingAttempts > 0`) $\rightarrow$ Giao diện hiển thị `passed = false` và **không làm lộ đáp án đúng** (`answersRevealed = false`).
   - Nộp bài lại đạt (điểm thô $\ge 60\%$ trước khi làm tròn) $\rightarrow$ Hiển thị `passed = true`, mở khóa chi tiết đáp án đúng (`answersRevealed = true`) và bài học chuyển `Completed`.
5. **Xem Dashboard cá nhân (`My Courses`):** Chứng minh điểm số hiển thị là `latestScore` (độc lập với `bestScore` ở màn hình Giảng viên).