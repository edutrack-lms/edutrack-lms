# Security Review — user.service.js hardening (Tú, Database/Auth/Security Lead)

## Phạm vi rà soát
`backend/services/user.service.js` (bổ sung), `backend/config/db.js` (mới), `migrations/002_auth_hardening.sql` (mới), `scripts/seed-auth-users.js` (mới), `.env.example`.

Không đổi `password.service.js`/`token.service.js`/`hashPassword()`/`verifyPassword()` — rà soát lại thấy đã đáp ứng đầy đủ:
- bcrypt cost 12, giới hạn mật khẩu 8–72 byte UTF-8.
- `verifyPassword` trả `false` an toàn khi sai, không crash.
- Access/refresh secret bắt buộc khác nhau, tối thiểu 32 byte, fail-fast nếu thiếu/trùng — không có fallback secret mặc định nào trong code.
- `verifyAccessToken`/`verifyRefreshToken` dùng 2 secret tách biệt hoàn toàn — access token không verify được bằng refresh secret và ngược lại (do `jwt.verify` sẽ ném lỗi sai chữ ký).
- Payload có kiểm tra `tokenType` (`access`/`refresh`) — refresh token gửi nhầm vào chỗ cần access token sẽ bị từ chối ở bước `payload.tokenType !== tokenType`.

## Kết quả — phần Tú bổ sung

| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| Email normalization | ✅ Mới thêm | `normalizeEmail()` trim + lowercase trong `user.service.js` |
| Email uniqueness — tầng ứng dụng | ✅ | `ON CONFLICT (email) DO NOTHING` + kiểm tra tường minh trước insert |
| Email uniqueness — tầng DB (lớp phòng thủ 2) | ✅ Mới thêm | `migrations/002_auth_hardening.sql`: `CREATE UNIQUE INDEX ON users (LOWER(email))` — chặn cả trường hợp có code khác bỏ qua service layer |
| Lookup theo email/id | ✅ Mới thêm | `findUserByEmail(db, email)`, `findUserById(db, userId)` — trả `null` khi không tìm thấy |
| Role/status contract | ✅ Mới thêm | Export `VALID_ROLES`, `VALID_STATUSES`, hàm `isActiveUser()` |
| Role mặc định khi đăng ký | ✅ Giữ nguyên | Gán cứng `'student'` trong câu SQL, không nhận từ input |
| Không lộ lỗi DB nhạy cảm | ✅ Giữ nguyên | Logic wrap lỗi cũ không đổi |
| Seed dữ liệu test | ✅ Mới thêm | `scripts/seed-auth-users.js` — ngoài `/migrations`, không được CI/deploy tự động gọi |
| Mật khẩu seed | ✅ Từ `.env` | `SEED_TEST_PASSWORD`, cảnh báo console nếu dùng giá trị mặc định local |
| DB pool dùng chung | ✅ Mới thêm | `backend/config/db.js` — cần Quân đổi `index.js` sang import từ đây |
| Migration không sửa âm thầm bản cũ | ✅ | `001_init_schema.sql` giữ nguyên, thêm `002_auth_hardening.sql` |
| Migration chạy được từ DB rỗng | ✅ | `002` chỉ thêm index, không phụ thuộc dữ liệu có sẵn |

## Việc cần Quân xác nhận trước khi merge
1. Đổi `index.js` sang dùng `require('./config/db')` thay vì tự tạo `Pool` riêng.
2. CI (`ci.yml`) cần chạy thêm `migrations/002_auth_hardening.sql` sau `001_init_schema.sql`, trước bước test — nhờ Quân hoặc Tài cập nhật bước "Apply database migrations" trong workflow.
3. Khi viết route, dùng đúng các hàm mới theo `docs/user-service-usage-for-quan.md`.

## Rủi ro còn mở (ngoài phạm vi Tú)
- Chưa có rate limiting / khóa tài khoản tạm sau N lần đăng nhập sai — không bắt buộc theo SRS SEC-01→08, ghi nhận là rủi ro đã biết.
- Việc **gọi** `isActiveUser()` đúng chỗ (login, middleware) là trách nhiệm của Quân khi tích hợp.
