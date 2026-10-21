Title: docs/db: xác minh AC #36 và chuẩn bị bàn giao runtime Neon an toàn

Refs #36, #116, #128.

Bổ sung mapping Migration 005/atomic submit theo hai AC #36 đã cung cấp, hai
regression kiểm tra rollback toàn bộ snapshot tại progress INSERT và enrollment
UPDATE, cùng công cụ đối chiếu runtime/baseline chỉ đọc. Thêm helper Windows
chuẩn bị password/URL mới ngoài repository sau báo cáo lộ password runtime;
helper không tự kết nối hay đổi password Neon.

Validation: local Node 24.19.0/PostgreSQL 14.24, hai ca mới đạt, toàn bộ backend
204 pass/0 fail/0 skip. SQL đổi password và kết thúc session đã kiểm tra trong
PostgreSQL local/SCRAM riêng; PowerShell parser, URL/TLS guards và crypto đạt.
Chưa chạy phần ACL trên Windows hoặc thực thi thay đổi trên Neon.

Review #128 tại 49af414 có 202 tests local đạt riêng; 204 là số của main cộng
test mới trong nhánh này. Bằng chứng và phạm vi nằm trong docs/evidence.

Không thay đổi schema/service sản phẩm, quyền hoặc dữ liệu Neon trong lượt này.
Chưa xác minh live trên máy An/Tài; ngày seed gốc chưa có log. Giữ #116 mở.
