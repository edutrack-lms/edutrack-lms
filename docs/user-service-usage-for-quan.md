# Sample usage — user.service.js (gửi Quân tham khảo khi tích hợp API)

## ⚠️ Việc cần Quân tự làm (Tú không tự sửa route/index.js)

`backend/index.js` hiện đang tự tạo `Pool` riêng trong file, chỉ dùng cho `/health`.
Từ giờ có `backend/config/db.js` export sẵn `pool` dùng chung. Nhờ Quân đổi:

```js
// Trước
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
```

thành:

```js
// Sau
const { pool } = require('./config/db');
```

Chỉ 1 dòng, không đổi logic `/health` hay route nào khác. Lý do: nếu mỗi service/route tự tạo `Pool` riêng, ứng dụng sẽ mở nhiều connection pool song song, dễ vượt giới hạn connection của Postgres.

## ⚠️ CI cần chạy thêm 1 migration mới

Có `migrations/002_auth_hardening.sql` (thêm unique index case-insensitive cho email) — nhờ Quân/Tài cập nhật bước "Apply database migrations" trong `ci.yml` để chạy cả `001_init_schema.sql` và `002_auth_hardening.sql` theo đúng thứ tự, trước bước chạy test.

## Import

```js
const {
  createStudent,
  findUserByEmail,
  findUserById,
  normalizeEmail,
  isActiveUser
} = require('./services/user.service');
const { pool } = require('./config/db');
```

Tất cả hàm đều nhận `db` (Pool hoặc Client) làm tham số đầu tiên — Quân truyền `pool` từ `config/db.js` vào khi gọi trong route bình thường; khi viết test có transaction rollback thì truyền `Client` riêng (xem `tests/user.service.integration.test.js` làm ví dụ).

## 1. Đăng ký (POST /auth/register)

```js
try {
  const user = await createStudent(pool, { name, email, password });
  // user = { id, name, email, role } — role luôn là 'student', KHÔNG có password_hash
  return res.status(201).json({ user });
} catch (error) {
  if (error.code === 'EMAIL_ALREADY_EXISTS') {
    return res.status(409).json({ code: error.code, message: error.message, requestId: req.requestId });
  }
  if (['INVALID_INPUT', 'INVALID_NAME', 'INVALID_EMAIL'].includes(error.code)) {
    return res.status(400).json({ code: error.code, message: error.message, requestId: req.requestId });
  }
  next(error); // USER_CREATE_FAILED và các lỗi không lường trước -> 500
}
```

## 2. Đăng nhập (POST /auth/login)

```js
const { verifyPassword } = require('./services/password.service');

const userRow = await findUserByEmail(pool, email); // trả về đầy đủ, có password_hash, hoặc null
if (!userRow || !(await verifyPassword(password, userRow.password_hash))) {
  return res.status(401).json({ code: 'AUTH_INVALID_CREDENTIALS', message: '...', requestId: req.requestId });
}
if (!isActiveUser(userRow)) {
  return res.status(401).json({ code: 'AUTH_ACCOUNT_SUSPENDED', message: '...', requestId: req.requestId });
}
// ký token bằng userRow.id + userRow.role, KHÔNG trả userRow trực tiếp trong response
// — chỉ trả { id, name, email, role } (bỏ password_hash, status)
```

## 3. Middleware xác thực (dùng cho mọi route cần Bearer token)

```js
const userRow = await findUserById(pool, payload.sub);
if (!isActiveUser(userRow)) {
  return res.status(401).json({ code: 'AUTH_TOKEN_INVALID', message: '...', requestId: req.requestId });
}
req.user = { id: userRow.id, name: userRow.name, email: userRow.email, role: userRow.role };
```

## Lưu ý quan trọng

- `findUserByEmail` / `findUserById` trả về **bản ghi đầy đủ** (có `password_hash`) hoặc `null` nếu không tìm thấy — dùng nội bộ trong service/middleware, **KHÔNG BAO GIỜ** trả thẳng ra response.
- `createStudent` đã tự chuẩn hóa email (trim + lowercase) và tự hash password — không cần làm lại các bước này ở controller.
- Mọi hàm ném lỗi có `error.code` (ví dụ `EMAIL_ALREADY_EXISTS`, `INVALID_EMAIL`) — Quân tự quyết định map sang HTTP status/response shape nào, Tú không tự định nghĩa response shape.
- Nếu cần thêm hàm mới trong `user.service.js` (ví dụ: update profile, đổi role bởi admin), nhắn Tú trước — Tú sẽ viết kèm test tương ứng.
