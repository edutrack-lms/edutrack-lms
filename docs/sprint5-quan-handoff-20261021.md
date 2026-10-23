# Sprint 5 — Phần backend và bàn giao của Quân ngày 21/10/2026

## Mốc tích hợp

- `main` tại thời điểm bàn giao: `1c2e0463696925bdf0f5b254ed81725f5cea5eb6`.
- Các PR #115, #121, #122, #123, #124, #125, #126, #127 đã merge.
- Code/backend contract, migration và cấu hình Neon đã có trên main; chưa kết luận toàn bộ Sprint 5 nghiệm thu đạt.
- Nếu có PR sửa lỗi hoặc bổ sung sau mốc này, mọi người ghi SHA thực tế; Quân cập nhật mốc chung sau merge.
- [Hướng dẫn chạy](neon-local-setup.md), [quyền runtime](SPRINT5_NEON_RUNTIME_ROLE.md), [matrix QA](sprint5-test-matrix.md).

## Phần Quân đã kiểm tra

- Backend dùng một pool từ `backend/config/db.js`; `createApp({ db = pool })` vẫn cho phép inject DB.
  Test `backend/tests/db.pool.test.js` xác nhận pool của ứng dụng và config là cùng một đối tượng.
- Bổ sung `role` lấy từ `current_user` vào `npm run db:check` để đối chiếu đúng kết nối backend.
  Ba trường cũ status/database/version được giữ; lệnh chỉ thực hiện SELECT.
- Kiểm tra với role LOGIN không có quyền quản trị trên DB local riêng: chạy từ root/backend đều trả role DB đúng;
  kết nối thất bại trả exit 1 và thông báo chung, không in credentials.
- Backend: **202 pass / 0 fail / 0 skip** trên Node 26.5.0/PostgreSQL 18 local.
  Coverage routes/services/middleware: lines 92,20%, branches 89,23%, functions 96%.
- Frontend: **30 pass / 0 fail**, build thành công; lint exit 0 với 10 warning có sẵn.
  Build vẫn cảnh báo chunk JavaScript lớn hơn 500 kB.
- [Báo cáo local có phạm vi và digest nguồn](evidence/sprint5-quan-closeout-20261021/verification.json).
  Số liệu này không phải kết quả CI hoặc lượt xác minh Neon mới.
- Issue #75 có thể đóng theo implementation đã merge và evidence shared-pool; việc xác minh role Neon mới theo dõi riêng ở #116.

## Các bước nhóm thực hiện trên mốc chung

| Owner | Việc tiếp theo | Evidence cần bàn giao |
| --- | --- | --- |
| An + Tài | Xác nhận nhận đủ URL/tài khoản riêng; kiểm tra danh tính role, health và login. Nghiệm thu Player/video thật trên Neon trước, sau đó Quiz/Editor/Dashboard | SHA thực tế, môi trường, người chạy/thời gian, fixture IDs, expected/actual, ảnh/log đã loại secrets |
| Tú | Hỗ trợ xác nhận quyền runtime; đối chiếu baseline trước/sau; ghi nhận fixture mới và nguồn/ngày seed | Kết quả role/quyền qua kết nối runtime, IDs mới, đối chiếu dữ liệu và liên kết evidence |
| Tài | Hoàn tất phần QA còn thiếu, chạy CI và cập nhật mapping test | Run/tested SHA, pass/fail/skip và danh sách ca chưa chạy riêng |
| Linh | Đối chiếu TC-QUIZ-01..07, cập nhật trạng thái PR/matrix/backlog, tổng hợp Review/Retrospective | Mỗi AC gắn evidence; phần chuyển tiếp có owner và quyết định của Quân |
| Quân | Review/sửa lỗi backend được báo, cập nhật SHA sau merge, quyết định nghiệm thu dựa trên evidence | Kết luận theo AC; chưa đóng #116 hoặc Sprint 5 khi còn thiếu xác minh |

Danh tính role không chứng minh đủ quyền DML hoặc UI/Player đạt.
An/Tài tạo course/student riêng có nhãn người chạy; không thay đổi tám tài khoản demo gốc,
không reset fixture evidence, không chạy suite tự động lên DB Neon chung.

## QA còn theo dõi

- Bốn skip còn trong main ở thời điểm bàn giao: PG-20 (các duration); enrollment dropped;
  video processing/failed giữ progress nhưng ẩn URL; course draft theo vai trò.
- Browser Player cần thêm evidence/test ngưỡng 90% và sticky completion.
  Resume, payload/lưu DB, pause và retry đã có test; không viết lại các ca đó chỉ vì checklist cũ chưa cập nhật.
- QZ-REV-05: đã từng đạt, lượt sau trượt và vẫn còn quota nhưng đáp án tiếp tục mở.
- Dashboard: đối chứng latest/best (40 → 80 → 60) và mẫu số các cặp student/quiz đã nộp.
- #112: Tài đã báo không còn tái hiện trên `81ea926`; An/Tài xác nhận trên mốc chung rồi cập nhật/đóng issue.
- #36, #41: owner đối chiếu AC và gắn các test/CI đã có trước khi quyết định đóng;
  không coi issue còn mở là bằng chứng phải triển khai lại.

## Điều kiện chốt

Giữ #116 mở cho xác minh role mới và UI/Player độc lập. Quân chỉ chốt Sprint 5 khi AC
trong phạm vi có evidence, không còn lỗi chặn luồng học và có báo cáo QA tổng hợp.
Nếu cần chuyển tiếp, ghi rõ việc còn thiếu, owner và quyết định; không tính skip là pass.
At-risk API, chart nâng cao và load test 1.000 người không được thêm vào phạm vi Sprint 5 qua biên bản này.

Workflow hiện chạy theo pull_request. Kết quả CI của từng PR không được mô tả là một run
trên SHA main cuối nếu GitHub chưa có run tương ứng.
