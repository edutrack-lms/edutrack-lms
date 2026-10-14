# BIÊN BẢN RÚT KINH NGHIỆM SPRINT 4 (RETROSPECTIVE)

- **Thời gian:** Cuối Sprint 4 (Tháng 10/2026)
- **Thành phần tham gia:** Cả 5 thành viên (Linh, Quân, Tú, An, Tài)
- **Người tổng hợp (PO/BA):** Trần Nguyễn Nhật Linh (M5)

---

## 1. WHAT WENT WELL (ĐIỂM LÀM TỐT)
- **Thực thi Gatekeeper & Contract-First hiệu quả:** Việc chốt 3 quyết định kiến trúc (D1, D2, D3) và đóng băng hợp đồng OpenAPI trước khi code đã giúp An (Frontend) và Quân (Backend) tích hợp mượt mà ngay lần đầu, không bị lệch cấu trúc JSON của Video Player và Progress.
- **Chuẩn hóa đặt tên nhánh nhất quán:** Chuyển đổi thành công sang quy ước `feature/<ISSUE-ID>-<mô-tả-ngắn>`, giúp việc tra cứu commit, PR và quản lý liên kết trên GitHub Projects / Development Panel rõ ràng và trực quan hơn rất nhiều so với Sprint 3.
- **Bảo vệ toàn vẹn dữ liệu đa tầng (Defense-in-depth):** Bên cạnh logic kiểm tra quyền và Sticky Completed ở tầng Backend, Tú (Database) đã chủ động gia cố thêm Migration 004 với 2 ràng buộc `CHECK (duration > 0)` và `CHECK (completed = false OR percent >= 90)`, ngăn chặn hoàn toàn dữ liệu rác ở cấp DB.
- **Phân định ranh giới Analytics & Progress chính xác:** Quá trình trao đổi và review tài liệu `analytics-events.md` diễn ra nghiêm túc, làm rõ sự khác biệt giữa biến trạng thái nghiệp vụ (`watchedSeconds`, `percent` trong DB) với dữ liệu quan sát hành vi (`sessionWatchSeconds`, `positionPercent` trong log sự kiện), tránh gây nhầm lẫn cho Frontend.
- **Kiểm thử tự động bao phủ đúng trọng tâm:** Tài (QA) đã xây dựng bộ test Playwright kiểm thử chính xác các ngưỡng biên 89%, 90%, 91%, luật Sticky Completed và kiểm soát bảo mật SEC-03 (chặn 403 đối với sinh viên chưa enroll).

---

## 2. PROBLEMS & BOTTLENECKS (VẤN ĐỀ TỒN TẠI)
- **Phát sinh Migration ngoài kế hoạch ban đầu:** Kế hoạch đầu Sprint 4 dự kiến không tạo migration mới (chỉ dùng schema Sprint 1). Tuy nhiên, việc phát sinh Migration 004 để bổ sung CHECK constraint diễn ra giữa sprint mà chưa được cập nhật kịp thời vào tài liệu kế hoạch chung, suýt gây hiểu lầm về scope.
- **Độ trễ đồng bộ môi trường kiểm thử Database:** Migration 004 mới chỉ được verify độc lập trên môi trường DB test riêng của Tú và môi trường của Quân; môi trường CI/DB test của Tài và DB dùng chung vẫn chưa được đồng bộ xác nhận đồng thời.
- **Áp lực dồn tải sang Sprint 5:** Do quyết định D3 dời tính năng % hoàn thành khóa học (FR-16) và các màn hình Dashboard (FR-17, FR-18, UI-08) sang Sprint 5, khối lượng công việc của Sprint 5 sẽ tăng lên đáng kể (vừa làm Quiz Engine, vừa làm báo cáo tiến độ).

---

## 3. ACTION ITEMS CHO SPRINT 5 (HÀNH ĐỘNG CẢI TIẾN)
1. **Lập Contract Freeze sớm cho phân hệ Quiz & Progress tổng hợp:** Vì Sprint 5 tiếp nhận các hạng mục dời từ Sprint 4 kết hợp với bài thi trắc nghiệm (Quiz), Linh (M5) và Quân (M2) cần chốt sớm API contract cho cả Quiz nộp bài tự động (< 1s) lẫn công thức tính % hoàn thành theo BR-05 ngay ngày đầu Sprint 5.
2. **Đồng bộ hóa môi trường Database toàn diện:** Bắt buộc chuỗi migration `001 → 004` phải được áp dụng và verify đồng nhất trên 100% môi trường (Local của cả 5 bạn, GitHub Actions CI runner của Tài và DB Staging).
3. **Thực thi Transaction ACID chặt chẽ khi nộp bài:** Chuẩn bị sẵn giải pháp giao dịch cơ sở dữ liệu (Database Transaction) theo đúng yêu cầu BR-10 cho thao tác nộp Quiz: lưu bài làm, chấm điểm và cập nhật tiến độ phải thành công cùng lúc hoặc rollback toàn bộ nếu có lỗi.
4. **Tiếp tục duy trì kỷ luật PR:** Giữ vững quy ước đặt tên nhánh `feature/<ISSUE-ID>-...` và bắt buộc chèn từ khóa `Closes #ID` trong mọi PR để tự động hóa hoàn toàn luồng Kanban.