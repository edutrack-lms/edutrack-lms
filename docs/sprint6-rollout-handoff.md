# Bàn giao rollout DB sau nghiệm thu Sprint 6

Quân chốt ngày 08/11/2026: **đóng phần AC code/schema/quyền của #40 theo evidence đã đạt; rollout Neon/môi trường chung theo dõi tại #50**, phối hợp đợt deployment #51. Người phụ trách DB: Tú; Quân phối hợp Backend và kiểm ứng dụng. Không cần tạo thêm issue trùng với công việc cấu hình CSDL môi trường triển khai của #50.

Refs #40, #50, #51, #139, #142.

## Trạng thái bàn giao

- Nguồn triển khai: main sau #139 `1b1dcae`, hoặc một revision phát hành sau đó đã được nhóm xác nhận và kiểm thay đổi liên quan.
- Migration: duy nhất `migrations/006_analytics_foundation.sql`, hash SHA256 `9028e7d13692c3dff1cf7f5b21e2f85169fbb8d3855254a7e566ba69f1cf1bf4`; giữ 001–005.
- CLI giữ `analytics:capture`, `db:preflight`, `db:fixture:s6`. Fixture script chỉ dùng trên DB test/QA riêng, không đưa seed vào rollout chung.
- Policy đã chốt: API dùng runtime riêng; Snapshot dùng operator nội bộ có SELECT nguồn, SELECT/INSERT Snapshot và UPDATE(id) courses để FOR SHARE. Quyền UPDATE(id) có khả năng sửa ID thật; không cấp rộng hơn hoặc dùng operator cho API/browser.
- Code/QA đã đạt và Tú đã Approve delta 8c7119f. Chưa có kết luận đã áp migration/quyền hoặc nghiệm thu runtime trên Neon chung.

## Thứ tự thực hiện tại #50

1. **Tú và Quân xác nhận target trước khi thao tác:** environment, DB/schema, revision Backend, runtime/operator và người áp thay đổi. Bàn giao credentials qua cấu hình private, không gửi vào chat/PR hoặc log. Theo kế hoạch backup/restore của #50, xác nhận cách khôi phục trước khi apply.
2. **Preflight chỉ đọc:** kiểm schema/data và effective grants của hai role, gồm quyền theo cột, PUBLIC, membership/NOINHERIT. Nếu thiếu target hoặc checker FAIL thì dừng và báo đúng nguyên nhân, không tự sửa/xóa dữ liệu để vượt kiểm.
3. **Owner áp thay đổi đã review:** nâng cấp 006 và grants theo [runbook](sprint6-db-audit-runbook.md). Migration và grants là hai bước riêng; không cấp UPDATE toàn bảng courses hoặc UPDATE/DELETE/TRUNCATE Snapshot/Audit trái policy. Kiểm preflight lại sau apply.
4. **Quân cấu hình/chạy ứng dụng và phối hợp Tú kiểm vận hành:** dùng tài khoản/dữ liệu kiểm được nhóm chỉ định; kiểm Analytics, ghi Watch Session/Audit, operator capture rồi retry giữ batch cũ. Mọi thao tác ghi phải được giới hạn trước; không chạy test suite tự động, cố tình cấp sai quyền, reset hoặc seed trên DB chung. Các probe phá lỗi tiếp tục dùng DB test riêng.
5. **Tú bàn giao report, Quân đối chiếu ứng dụng:** ghi revision, target không nhạy cảm, thời điểm, preflight/grants, expected/actual và kết quả smoke. Kết luận rõ đã rollout hay còn bước nào chờ; #50/#51 chỉ đóng khi đủ toàn bộ AC của chính các issue đó.

Snapshot vẫn chạy thủ công trước khi có scheduler riêng. Không tái chụp kỳ đã frozen để buộc bằng live mới. Không DROP cột/dữ liệu khi lùi ứng dụng; dùng hướng xử lý tương thích/forward-fix trong runbook và kế hoạch khôi phục của target.

Việc chuyển tiếp này tách trạng thái triển khai khỏi nghiệm thu tính năng, giữ nguyên policy/AC Sprint 6 và không nhận test local/CI thành evidence Neon.
