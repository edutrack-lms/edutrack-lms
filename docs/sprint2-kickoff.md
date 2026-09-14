# Sprint 2 — Auth/RBAC Kickoff

**Ngày bắt đầu:** 14/09/2026
**Trọng tâm:** Authentication / RBAC & Database nền tảng

---

## 0. Quy ước đã chốt từ Sprint 1 (giữ nguyên, không đổi)

- Sử dụng **JWT**, không dùng session.
- Token gửi qua header: `Authorization: Bearer <token>`.
- Format lỗi chung:
  ```json
  {
    "code": "ERROR_CODE",
    "message": "Error message",
    "requestId": "request-id"
  }
  ```
- Mật khẩu hash bằng **Bcrypt**, cost ≥ 10.
- Mọi thay đổi API/Database sau khi chốt phải báo group và cập nhật tài liệu liên quan — không tự ý đổi âm thầm.

---

## 1. Phạm vi mới của Sprint 2

### 1.1 Đăng ký tài khoản
- Thêm API đăng ký tài khoản.
- Chỉ sử dụng **email**, không dùng username.
- Đã khớp với schema hiện tại → **Tú không cần tạo migration mới**.

### 1.2 Lấy thông tin tài khoản hiện tại
- Thêm API: `GET /auth/me`
- Dùng JWT để lấy thông tin người dùng hiện tại.

### 1.3 Đăng xuất
Xử lý hoàn toàn ở **Frontend**:
- Xóa token ở phía client.
- Xóa trạng thái đăng nhập.
- Redirect người dùng về trang Login.

**Không cần:**
- API `/auth/logout`.
- Bảng blacklist token.
- Cơ chế thu hồi JWT ở Backend trong Sprint 2.

---

## 2. Phân công công việc

### Linh — PO/BA
- Cập nhật `backlog.md` để phản ánh scope mới của Sprint 2.
- Cập nhật Acceptance Criteria của Issue `BE-AUTH-01`, bổ sung: đăng ký bằng email, đăng nhập bằng email, `GET /auth/me`, đăng xuất ở Frontend.
- Kiểm tra các Issue Sprint 2 có đủ Assignee, Story Point, Sprint, Acceptance Criteria.
- Xác nhận các yêu cầu sau khi nhóm thống nhất contract.

### Quân — Backend/API Lead
**Việc ưu tiên đầu tiên: cập nhật OpenAPI trước khi code.**

Thứ tự thực hiện:
1. Cập nhật `openapi-spec.yaml`:
   - `POST /auth/register`
   - `POST /auth/login`
   - `GET /auth/me`
   - JWT security scheme, request/response schema, error response, HTTP status code.
2. Gửi OpenAPI đã cập nhật (qua PR riêng) cho Linh, Tú, An, Tài review.
3. Sau khi contract được xác nhận, triển khai:
   - API đăng ký, đăng nhập, `GET /auth/me`.
   - Authentication middleware.
   - RBAC middleware.
   - Kết nối bảng `users` hiện có, kiểm tra mật khẩu bằng Bcrypt.
   - Tạo JWT sau khi đăng nhập thành công.
4. Viết unit test cho Auth Service và middleware.
5. Cập nhật tài liệu nếu có thay đổi.
6. Tạo PR, nhờ review, kiểm tra CI trước khi merge.

### Tú — Database/Auth/Security
- Rà soát bảng `users` hiện tại, xác nhận đủ các trường: `email` (UNIQUE), `password_hash`, `role`, `status`.
- Không cần thêm migration nếu schema hiện tại đã đáp ứng đủ.
- Chuẩn bị seed data cho 3 role: `STUDENT`, `INSTRUCTOR`, `ADMIN`.
- Xác nhận với Quân: tên field, kiểu dữ liệu, giá trị hợp lệ của `role`/`status`.
- Kiểm tra bảo mật: không lưu password dạng plaintext, không commit JWT secret, không đưa token thật vào repository.

### An — Frontend/UI-UX
- Dựng giao diện: Login, Register, hiển thị lỗi, loading state, redirect sau đăng nhập.
- Xử lý đăng xuất ở Frontend: xóa JWT/token, xóa trạng thái người dùng, redirect về Login.
- Tạo service gọi Auth API.
- Có thể bắt đầu ngay bằng mock API, không cần chờ Backend hoàn thành.
- Khi OpenAPI được chốt, đảm bảo request/response của Frontend khớp với contract.

### Tài — QA/DevOps/Integration Test
- Viết test case trước dựa trên OpenAPI contract:
  - Đăng ký: email hợp lệ / email đã tồn tại / dữ liệu không hợp lệ.
  - Đăng nhập: đúng / sai mật khẩu / email không tồn tại.
  - Token: thiếu / không hợp lệ / hết hạn.
  - Truy cập: sai role / đúng role.
  - `GET /auth/me` với token hợp lệ.
- Khi Backend hoàn thành API thật, chuyển các test case sang integration test.
- Kiểm tra test và CI chạy ổn định.

---

## 3. Việc phải làm trước và việc có thể làm song song

### Việc cần làm trước

```
Cập nhật OpenAPI Auth (Quân)
        +
Xác nhận User/Role/Status trong DB (Tú)
        ↓
Review và chốt contract (Linh, Tú, An, Tài review)
        ↓
Bắt đầu triển khai chính thức
```

### Sau khi contract được chốt — làm song song

| Thành viên | Có thể triển khai song song |
|---|---|
| Quân | Backend Register/Login/Me, Auth Middleware, RBAC |
| Tú | Rà soát schema, seed 3 role, kiểm tra security |
| An | UI Login/Register, mock API, xử lý logout phía client |
| Tài | Test case, test framework, chuẩn bị integration test |
| Linh | Cập nhật backlog/AC, review requirement, theo dõi tiến độ |

**Không được tự ý thay đổi API hoặc Database khi chưa báo nhóm.**

---

## 4. Mục tiêu cuối Sprint 2

Nhóm cần có một luồng Auth cơ bản có thể demo trực tiếp:

```
Register bằng email
        ↓
Password được hash bằng Bcrypt
        ↓
Login bằng email
        ↓
Backend tạo JWT
        ↓
Client gửi Authorization: Bearer <token>
        ↓
GET /auth/me
        ↓
Auth Middleware kiểm tra token
        ↓
RBAC Middleware kiểm tra role
```

Frontend đăng xuất bằng cách:

```
Xóa token → Xóa trạng thái đăng nhập → Redirect về Login
```

**Kết quả quan trọng nhất của Sprint 2:** Auth API, JWT, `/auth/me`, Register/Login, Auth Middleware và RBAC phải thống nhất giữa OpenAPI, Backend, Frontend, Database và Test.
