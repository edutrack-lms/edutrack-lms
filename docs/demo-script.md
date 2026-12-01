# KỊCH BẢN DEMO TRỰC TIẾP (LIVE DEMO SCRIPT) — EDUTRACK LMS

- **Môi trường chạy:** Docker Compose (Build đúng Release SHA/Digest đã chốt).
- **Nguyên tắc:** Thao tác mượt mà theo 3 vai trò thật, không F12 sửa code, không tự tăng quyền qua localStorage.

## LUỒNG 1: QUẢN TRỊ & HỆ THỐNG (Tài & Tú — 2 phút)
1. **Chứng minh AC-11 & CI/CD:** Hiển thị terminal hoặc trạng thái container đang chạy từ `docker-compose up --wait`, gọi `GET /health` trả về `200 OK`.
2. **Chứng minh Feature Flag & Isolation:**
   - Gọi thử endpoint nâng cao khi tắt cờ `ADVANCED_ANALYTICS_ENABLED=false` $\rightarrow$ Trả về `503` nhẹ nhàng nhưng luồng xem video và nộp quiz lõi vẫn chạy bình thường.
   - Bật lại cờ để vào luồng demo chính.

## LUỒNG 2: GIẢNG VIÊN SOẠN NỘI DUNG & PHÂN TÍCH LỚP (An thao tác, Linh thuyết minh — 4 phút)
1. Đăng nhập tài khoản **Instructor** (`instructor@demo...`).
2. **Tạo & Publish Course:** Vào Content Editor, cho thấy khóa `DRAFT` không xuất hiện ở danh mục công khai (`BR-01`); bấm Publish để mở khóa.
3. **Xem Analytics Dashboard (UI-08 / UI-10):**
   - Chỉ ra **6 thẻ KPI Cards** (Tổng học viên, Completion Rate, Watch Time, Số cặp quiz, Average Score, Pass Rate).
   - Chỉ ra **Biểu đồ tiến độ Module** và **Phổ điểm 5 bins** (Chart.js).
   - Vào **Bảng Video & Quiz:** Giải thích `hardestQuestion` và **Drop-off Proxy** (nhấn mạnh tooltip cảnh báo ảnh hưởng do seek/open session).
4. **Xem Tab Cảnh báo học viên (At-risk):**
   - Hiển thị 3 thẻ `Summary` giữ nguyên khi lọc bộ lọc (`ALL` / `HIGH_RISK` / `MODERATE_RISK` / `ON_TRACK`).
   - Giải thích rõ trường hợp sinh viên bị gắn cờ đỏ (`> 7 ngày không tiến độ video` VÀ `Quiz TB < 50%`) và sinh viên hưởng ân hạn 7 ngày đầu.
   - Co kéo trình duyệt sang kích thước Mobile `375px` để chứng minh Responsive không tràn trang.

## LUỒNG 3: SINH VIÊN HỌC TẬP & THI TRẮC NGHIỆM (An thao tác, Quân thuyết minh — 4 phút)
1. Đăng nhập tài khoản **Student** (`student@demo...`).
2. **Đăng ký khóa học $\le 3$ click (`NFR-12`):** Tìm khóa học vừa publish, xem trang Course Detail (nội dung đang bị khóa do chưa enroll - `BR-02`), bấm **Enroll**.
3. **Xem Video & Resume (`FR-10`):** Mở Video Player, tua đến đoạn bất kỳ, tải lại trang $\rightarrow$ Video tự động Resume đúng `lastPosition`. Tua qua mốc **90%** $\rightarrow$ Bài học nhảy sang `Completed`; tua ngược lại về 10% $\rightarrow$ Trạng thái `Completed` vẫn được bảo toàn (**Sticky Completed**).
4. **Làm Quiz Engine (`FR-11..13`):**
   - Giao diện **không có đồng hồ đếm ngược**. Trả lời câu Single choice và Multiple choice.
   - Nộp bài trượt (< 60đ) khi vẫn còn lượt $\rightarrow$ Giao diện **không làm lộ đáp án đúng** (`answersRevealed = false`).
   - Nộp bài lại đạt $\ge 60\text{đ}$ $\rightarrow$ Mở khóa đáp án đúng và bài học chuyển `Completed`.
5. **Xem Dashboard cá nhân (`My Courses`):** Chứng minh điểm số hiển thị là `latestScore` (độc lập với `bestScore` ở màn hình Giảng viên).