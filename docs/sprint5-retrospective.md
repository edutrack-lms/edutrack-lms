# BIÊN BẢN RÚT KINH NGHIỆM SPRINT 5 (RETROSPECTIVE)

- **Thời gian:** Bản tổng hợp cập nhật ngày 24/10/2026 (Dự thảo nghiệm thu Sprint 5)
- **Thành phần tham gia:** Cả 5 thành viên (Linh, Quân, Tú, An, Tài)
- **Người tổng hợp (PO/BA):** Trần Nguyễn Nhật Linh (M5)

---

## 1. WHAT WENT WELL (ĐIỂM LÀM TỐT)
- **Hoàn thành khối lượng công việc kép xuất sắc:** Dù tiếp nhận khối lượng lớn công việc dời từ Sprint 4 (FR-16, FR-17, FR-18 và tồn đọng Checkpoint C4) cộng với toàn bộ phân hệ Quiz Engine, toàn đội đã phối hợp nhịp nhàng để hoàn tất các tính năng cốt lõi đúng tiến độ.
- **Tính toàn vẹn dữ liệu và bảo mật được nâng lên cấp độ cao nhất:**
  - Migration 005 bổ sung 5 check constraints và partial unique index.
  - Thao tác nộp bài được bao bọc trong một Database Transaction duy nhất, có test kiểm chứng rollback 100% snapshot khi lỗi.
  - Bảo mật đề thi (409 QUIZ_LOCKED) và chính sách giấu đáp án được thực thi nghiêm ngặt ở cả backend và UI.
- **Nghiệm thu dứt điểm nợ kỹ thuật của Sprint 4:** Toàn đội đã đạt bước tiến lớn lớn với PR #113, #121 và gói evidence của An (MP4 local và bước đầu CDN). Tuy nhiên, nhóm thống nhất giữ Issue #33 và Checkpoint C4 ở trạng thái mở cho đến khi Tài sửa xong test PR #132 và có bằng chứng CDN sticky/reload hoàn chỉnh
- **Tự động hóa kiểm thử bao phủ đa tầng:** Từ Backend integration test (202 test pass), Frontend React test (30 pass), API test suite đến Browser E2E Playwright trên DB test (PR #123).
- **Tiến bước quan trọng trong triển khai Cloud Database:** Kết nối thành công hệ thống với PostgreSQL trên Neon qua WebSocket pool, có phân quyền role rõ ràng giữa chủ sở hữu (owner) và ứng dụng chạy thực tế (runtime role).

---

## 2. PROBLEMS & BOTTLENECKS (VẤN ĐỀ TỒN TẠI)
- **Sự cố an toàn thông tin mật khẩu runtime:** Mật khẩu kết nối database runtime bị lọt vào kênh trao đổi nội bộ, dẫn tới việc phải tạm dừng backend để reset mật khẩu và sinh ra các script phụ trợ, làm chậm tiến độ nghiệm thu cuối sprint trên môi trường chung.
- **Phụ thuộc vào fixture video cục bộ:** Bộ test Player E2E ngưỡng 90% vẫn dựa vào server fixture cục bộ (`localhost:4174`), chưa hoàn toàn độc lập với video CDN trên môi trường cloud.
- **Gánh nặng kiểm thử do dồn tính năng:** Số lượng test case tăng vọt khiến việc chạy test và đối chiếu mất nhiều thời gian; xuất hiện tình trạng một số ca test phụ bị skip chưa được giải quyết dứt điểm.
- **Lỗ hổng trong kịch bản kiểm thử (Test Assertion Flaw):** Test case Player Sticky (#132) bị lỗi logic khi viết assertion: Dù cố tình chặn request lưu tiến độ, test vẫn báo Pass vì đọc lại dữ liệu cũ last_position=110 có sẵn từ seed demo. Điều này cho thấy test tự động nếu không kiểm tra sự thay đổi trạng thái mới thì có thể tạo ra "xanh giả" (False Positive).
- **Nhầm lẫn kênh trao đổi PR:** Reviewer đăng nhầm nhận xét của PR #132 sang PR #133, gây hiểu lầm rằng test Dashboard bị lỗi Player.

---

## 3. ACTION ITEMS CHO SPRINT 6 (HÀNH ĐỘNG CẢI TIẾN)
1. **Thiết lập quy trình bảo mật Secret & Credentials nghiêm ngặt:** Tuyệt đối không gửi chuỗi kết nối, token hay mật khẩu vào kênh chat hoặc issue. Tất cả cấu hình nhạy cảm phải bàn giao qua tệp `.env` riêng biệt hoặc file cấu hình cục bộ được bảo vệ quyền truy cập.
2. **Quy tắc nghiệm thu môi trường Cloud:** Không chạy test suite tự động làm thay đổi dữ liệu trên database Neon dùng chung; mọi bài test tự động phải chạy trên schema ngẫu nhiên hoặc DB test riêng.
3. **Đề xuất xử lý Issue #116:** Đề xuất đóng dứt điểm Issue #116 ngay đầu Sprint 6 sau khi Tài xác minh độc lập trên máy cá nhân (chờ Quân và nhóm thống nhất chốt)
4. **Tập trung vào phân tích số liệu chuyên sâu:** Sprint 6 quay lại đúng trọng tâm theo kế hoạch: triển khai biểu đồ phân tích (Chart.js), phân tích điểm rơi video (Drop-off point), tổng hợp thời gian xem (Watch time) và lưu trữ snapshot analytics (DB-AUDIT-01).
5. **Kỷ luật viết Test Assertion:** Khi viết test kiểm tra lưu dữ liệu (POST/PUT), bắt buộc phải assert phản hồi trả về thành công (HTTP 200) và kiểm tra dữ liệu trong DB thực sự thay đổi so với trước khi gọi API, không assert trên dữ liệu seed tĩnh.
6. **Tiêu chí đóng Checkpoint:** Chỉ đóng Checkpoint C4 và Issue #33 khi có đầy đủ cả test tự động chạy đúng và bằng chứng chạy thực tế trên môi trường CDN/Cloud.