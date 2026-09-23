-- ============================================================
-- Migration: 002_auth_hardening.sql
-- Tác giả: Tú (Database/Auth/Security)
-- Mô tả: Bổ sung ràng buộc email case-insensitive ở tầng DB,
--        làm lớp phòng thủ thứ 2 sau khi user.service.js đã
--        normalize email (trim + lowercase) ở tầng ứng dụng.
--        KHÔNG sửa 001_init_schema.sql vì migration đó đã được
--        CI và các thành viên khác dùng.
-- ============================================================

-- Lưu ý: nếu bảng users đã có dữ liệu trùng email khác hoa/thường
-- (ví dụ "a@x.com" và "A@X.com" cùng tồn tại), lệnh dưới đây sẽ
-- báo lỗi "could not create unique index". Trong trường hợp đó
-- cần dọn dữ liệu trùng trước khi chạy migration này — với dữ
-- liệu hiện tại của dự án (mới, chưa có user thật) thì không có
-- rủi ro này.
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_unique
  ON users (LOWER(email));

-- ============================================================
-- HẾT MIGRATION 002
-- Kiểm tra: chạy sau 001_init_schema.sql, không lỗi.
-- ============================================================
