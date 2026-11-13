# Sprint 7 — kiểm ba luồng trên Docker Compose

Lê Nguyễn Vạn An · 13/11/2026 (Asia/Bangkok) · Refs #14, #15, #47.

Lượt này chạy Chromium trên Windows qua Nginx của Compose trên Alpine WSL 2. Compose khởi động từ checkout sạch [`9181cff` của #159](https://github.com/edutrack-lms/edutrack-lms/commit/9181cff0ed278e1cdac7ad3af04d7c08e2997d09). Checkout đó cung cấp cả UI lẫn backend. Git diff xác nhận mã backend sản phẩm và migrations 001–006 khớp `0304f480429265034afaf2c07895f4eab33717dd`.

- Docker Engine 29.9.3, Compose 5.6.1, WSL 2 kernel 6.18.58.1. PostgreSQL chạy trong volume cục bộ riêng. Phiên bản Chromium, PostgreSQL, SHA nguồn và hash runner nằm trong [checks.json](checks.json).
- Dữ liệu kỹ thuật lấy tài khoản demo do Compose tạo và tạo khóa, video, quiz mới. Nginx trả HTTP 206 cho range request và file MP4 khớp SHA-256 của fixture trong repo. Launcher giữ credentials trong thư mục Linux riêng.
- [Lượt Vite Preview 11/11](../sprint7-an-supplemental-20261112/README.md) giữ nguyên SHA và bằng chứng. [CI của #159](https://github.com/edutrack-lms/edutrack-lms/pull/159/checks) là lượt CI riêng của Quân.

## Kết quả

**3/3 luồng đạt, 0 fail, 0 skip** trên PostgreSQL 14.25. Guard và comparator của #159 đạt **14/14** trên Linux WSL. Sau khi tách hàm dùng chung, runner Vite Preview cũng đạt **11/11** trong lượt hồi quy riêng.

| Luồng | Kết quả thực tế |
| --- | --- |
| E2E-01 · Tạo, publish, enroll, phát và resume | Khóa nháp trả 404 cho học viên. Sau khi publish, học viên ghi danh qua UI (201), phát video từ Nginx, lưu vị trí khi tạm dừng (200) và mở lại trong sai số 1 giây. |
| E2E-02 · Quiz, tiến độ, Analytics | Bài nộp đạt 60/100. Tiến độ bài quiz là 100%, tiến độ toàn khóa là 50%, histogram có một mẫu trong bin `[60,80)`. [Ảnh kết quả quiz](e2e-quiz-result.jpg) |
| E2E-03 · Ownership, admin và feature flag | Hai giảng viên nhận 403 khi đọc chéo khóa. Admin đọc được dữ liệu khi bật tính năng. Sau khi launcher tắt tính năng, bốn panel báo lỗi, sáu KPI và API khóa học của học viên vẫn hoạt động. [Ảnh Dashboard sau khi tắt tính năng](e2e-admin-feature-off.jpg) |

Launcher đã dừng các container sau lượt chạy và giữ volume của project thử nghiệm.

## Lệnh tái tạo

Trong một distro WSL 2 đã có Docker Engine cục bộ, Compose, Git và Node.js, tạo checkout sạch của `9181cff`. Dùng tài khoản Linux thường có quyền gọi Docker. Chọn thư mục private chưa tồn tại, nằm ngoài checkout, và một thư mục bằng chứng mới. Runner tự gọi launcher để khởi động, đổi feature flag và dừng stack. Launcher giữ volume của project thử nghiệm.

Từ repo bằng chứng trên Windows, cài dependencies của `tests/` nếu cần và trỏ `S7_CHROMIUM_PATH` đến Chrome đã cài:

```powershell
npm --prefix tests ci
$env:S7_CHROMIUM_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node tests/sprint7/ui-compose.cjs EduTrack-S7-An-QA s7an /home/s7an/compose /home/s7an/s7-an-private-rerun ./test-results/s7-an-compose-rerun
```

Thay tên distro, tài khoản và đường dẫn theo checkout cục bộ. Tên thư mục kết quả cần mới cho mỗi lượt. Runner lấy mật khẩu demo từ WSL vào bộ nhớ tiến trình và chỉ ghi kết quả đã lọc.

## Còn chờ

Đối chiếu với expected chính thức A/B/C/D của Linh. Giữ `Refs #14, #15, #47` để Quân tổng hợp hồ sơ nghiệm thu.
