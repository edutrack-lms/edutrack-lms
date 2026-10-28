> **Hiện trạng 28/10 — main `8c4ebbe`:** #132 đã merge (head `23dd75f`), #130/#133/#134/#135/#137 đã merge. Evidence Player/runtime của Tài trên Neon đã được Quân đối chiếu và chấp nhận tại [Issue #116 comment 6448195510](https://github.com/edutrack-lms/edutrack-lms/issues/116#issuecomment-6448195510). Các Issue #33, #37, #116 hiện mở để Quân chốt kết luận và thực hiện đóng issue. Các mục bên dưới giữ nguyên làm lịch sử; trạng thái mới nhất xem khối này.

# BIÊN BẢN RÚT KINH NGHIỆM SPRINT 5 (RETROSPECTIVE)

- **Thời gian:** Bản dự thảo tổng hợp cập nhật ngày 25/10/2026 (Dự thảo nghiệm thu Sprint 5)
- **Người lập dự thảo (PO/BA):** Trần Nguyễn Nhật Linh (M5)
- **Thành phần tham gia xác nhận:** Dự thảo của PO/BA ghi nhận theo các phiên review kỹ thuật thực tế với Quân, Tú, An, Tài.

---

## 1. WHAT WENT WELL (ĐIỂM LÀM TỐT)
- **Hoàn thành khối lượng công việc kép xuất sắc:** Dù tiếp nhận khối lượng lớn công việc dời từ Sprint 4 (FR-16, FR-17, FR-18) cộng với toàn bộ phân hệ Quiz Engine, toàn đội đã phối hợp hoàn tất các tính năng cốt lõi đúng tiến độ trên `main` mốc `bcbdf9a`.
- **Tính toàn vẹn dữ liệu và bảo mật được nâng lên cấp độ cao nhất:** Migration 005 và Transaction ACID rollback 100% khi lỗi; khóa đề thi `409 QUIZ_LOCKED` ngay sau attempt đầu tiên; chính sách giấu đáp án được thực thi nghiêm ngặt.
- **Tiến độ thu hẹp nợ kỹ thuật Checkpoint C4 (Player E2E):** An đã hoàn thành xuất sắc việc bàn giao evidence UI trên Neon cho cả video MP4 local và gói CDN (ref `2c04ac6`). Evidence Player/runtime của Tài trên Neon đã được Quân đối chiếu và chấp nhận tại [Issue #116 comment 6448195510](https://github.com/edutrack-lms/edutrack-lms/issues/116#issuecomment-6448195510); Issue #33 và C4 hiện mở để Quân chốt kết luận và thực hiện đóng issue.
- **Tự động hóa kiểm thử đa tầng:** CI mới nhất (Run #40367457519, merge `f38cfb1` với `main` `8c4ebbe`) đạt 208 backend pass / 0 fail / 0 skip, 30 frontend pass và 115 Playwright pass / 0 fail / 0 skip (4 placeholder đã dọn qua PR #134).

---

## 2. PROBLEMS & BOTTLENECKS (VẤN ĐỀ TỒN TẠI)
- **Sự cố an toàn thông tin mật khẩu runtime:** Mật khẩu kết nối database runtime bị lọt vào kênh trao đổi nội bộ, dẫn tới việc phải tạm dừng backend để reset mật khẩu và sinh ra các script phụ trợ, làm chậm tiến độ nghiệm thu cuối sprint trên môi trường chung.
- **Phụ thuộc vào fixture video cục bộ:** Bộ test Player E2E ngưỡng 90% vẫn dựa vào server fixture cục bộ (`localhost:4174`), chưa hoàn toàn độc lập với video CDN trên môi trường cloud.
- **Gánh nặng kiểm thử do dồn tính năng:** Số lượng test case tăng vọt khiến việc chạy test và đối chiếu mất nhiều thời gian; xuất hiện tình trạng một số ca test phụ bị skip chưa được giải quyết dứt điểm.
- **Lỗ hổng trong kịch bản kiểm thử (Test Flaws & Race Conditions):**
  - *(Lịch sử) Head cũ của PR #132:* Assertion bị lỗi logic khi đọc lại dữ liệu seed tĩnh `last_position=110` khiến test báo "xanh giả".
  - *(Lịch sử) Head `5f6f68e` của PR #132:* Đã sửa lỗi 108s và điểm seed cũ, nhưng phát sinh blocker: timeout 2/3 lượt tại POST 0 do race condition giữa thao tác seek và thời điểm chờ phản hồi lưu tiến độ. → Đã xử lý ở head `23dd75f` và merge vào `main` (`8c4ebbe`).
- **Nhầm lẫn kênh trao đổi PR:** Reviewer đăng nhầm nhận xét của PR #132 sang PR #133, gây hiểu lầm rằng test Dashboard bị lỗi Player.

---

## 3. ACTION ITEMS CHO SPRINT 6 (HÀNH ĐỘNG CẢI TIẾN)
1. **Thiết lập quy trình bảo mật Secret & Credentials nghiêm ngặt:** Tuyệt đối không gửi chuỗi kết nối, token hay mật khẩu vào kênh chat hoặc issue. Tất cả cấu hình nhạy cảm phải bàn giao qua tệp `.env` riêng biệt hoặc file cấu hình cục bộ được bảo vệ quyền truy cập.
2. **Quy tắc nghiệm thu môi trường Cloud:** Không chạy test suite tự động làm thay đổi dữ liệu trên database Neon dùng chung; mọi bài test tự động phải chạy trên schema ngẫu nhiên hoặc DB test riêng.
3. **Kế hoạch xử lý Issue #116:** Ghi nhận là **Đề xuất (chờ Quân chốt)**: Sau khi Tài hoàn tất xác minh độc lập trên máy cá nhân, nếu các thủ tục cấp phát runtime an toàn hoàn tất thì đóng dứt điểm; nếu chưa kịp trước ngày chốt sprint thì chuyển tiếp quản lý sang đầu Sprint 6.
4. **Tập trung vào phân tích số liệu chuyên sâu:** Sprint 6 quay lại đúng trọng tâm theo kế hoạch: triển khai biểu đồ phân tích (Chart.js), phân tích điểm rơi video (Drop-off point), tổng hợp thời gian xem (Watch time) và lưu trữ snapshot analytics (DB-AUDIT-01).
5. **Kỷ luật viết Test Assertion:** Khi viết test kiểm tra lưu dữ liệu (POST/PUT), bắt buộc phải assert phản hồi trả về thành công (HTTP 200) và kiểm tra dữ liệu trong DB thực sự thay đổi so với trước khi gọi API, không assert trên dữ liệu seed tĩnh.
6. **Tiêu chí đóng Checkpoint:** Chỉ đóng Checkpoint C4 và Issue #33 khi có đầy đủ cả test tự động chạy đúng và bằng chứng chạy thực tế trên môi trường CDN/Cloud.