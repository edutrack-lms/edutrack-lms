# BIÊN BẢN ĐỐI CHIẾU & NGHIỆM THU SPRINT 2 (AUTH / RBAC)

- **Mã nhiệm vụ:** `PM-REVIEW-01`
- **Người thực hiện (PO/BA):** Trần Nguyễn Nhật Linh (M5)
- **Thời điểm nghiệm thu:** Cuối Sprint 2 (Tháng 09/2026)
- **Tài liệu đối chiếu:** `SRS_Topic_16.md` (v3.0), `openapi-spec.yaml`, Sprint 2 Kickoff (14/9)

---

## 1. MA TRẬN ĐỐI CHIẾU YÊU CẦU SRS VỚI THỰC TẾ TRIỂN KHAI

| Mã SRS | Yêu cầu nghiệp vụ (SRS v3.0) | OpenAPI Contract | Database Schema (PostgreSQL) | Backend Implementation | Frontend UI/Client | Kết quả QA & Evidence |
|:---|:---|:---|:---|:---|:---|:---|
| **FR-01** | Đăng nhập email/mật khẩu, trả về JWT access token (<=15p) + refresh token (<=7d). | `POST /api/v1/auth/login`<br>`POST /api/v1/auth/register`<br>`GET /api/v1/auth/me` | Bảng `users`: `email` (unique index), `password_hash` (bcrypt cost >= 10). | PR #68: Xử lý Login, Register (name, email, password), JWT generation, GET /auth/me. | PR #65: Form Login/Register, lưu token an toàn, session restore, logout xóa token client-side. | **Pass** (PR #71: 23 unit/integration tests passed trên CI). |
| **FR-02** | Phân quyền RBAC theo 3 vai trò: `student`, `instructor`, `admin`. | Schema `User` chứa enum role: `student`, `instructor`, `admin`. | PR #69: Seed dữ liệu mẫu đủ 3 vai trò chuẩn chữ thường. | PR #68: Middleware RBAC chặn đúng quyền, trả về mã HTTP 403 Forbidden. | PR #65: Role routing, tự động điều hướng đúng dashboard sau khi đăng nhập. | **Pass** (Kiểm thử chặn chéo quyền giữa các vai trò thành công). |
| **FR-03** | Admin tạo, khóa, xóa tài khoản người dùng. | Chuẩn bị sẵn trường `status` trong schema User. | Cột `status` trong bảng `users` sẵn sàng cho cờ khóa tài khoản. | Cấu trúc RBAC đã sẵn sàng phân quyền Admin. | Đang chờ phân hệ Admin Console. | *Chuyển tiếp:* Giao diện quản trị chi tiết sẽ triển khai ở Sprint tương ứng. |
| **FR-04** | Ghi log truy cập (audit log) cho các hành động nhạy cảm. | Schema `Error` chuẩn hóa `{ code, message, requestId }`. | Đã định hình cấu trúc dữ liệu theo dõi phiên. | Middleware gắn `requestId` để liên kết log (log correlation). | Frontend không log token/password ra console. | *Chuyển tiếp:* Module Audit Log tập trung thuộc phạm vi Sprint 6 (`DB-AUDIT-01`). |

---

## 2. TRẠNG THÁI NGHIỆM THU CÁC ISSUE SPRINT 2

1. **`FE-AUTH-01` (Lê Nguyễn Vạn An — Frontend):** **`Done`**
   - **Evidence:** Pull Request [#65](https://github.com/edutrack-lms/edutrack-lms/pull/65) — Hoàn thành trang Đăng nhập, Đăng ký (Họ tên, Email, Password), khôi phục phiên làm việc (session restore), điều hướng theo vai trò, và Đăng xuất 100% Client-side.
2. **`BE-AUTH-01` (Nguyễn Minh Quân — Backend):** **`Done`**
   - **Evidence:** Pull Request [#68](https://github.com/edutrack-lms/edutrack-lms/pull/68) — Hoàn thành API Register, Login, Me; cấp phát JWT; middleware kiểm tra quyền RBAC; chuẩn hóa cấu trúc lỗi `{ code, message, requestId }`.
3. **`DB-AUTH-01` (Phạm Văn Tú — Database):** **`Done`**
   - **Evidence:** Pull Request [#69](https://github.com/edutrack-lms/edutrack-lms/pull/69) — Chuẩn hóa chữ thường email (normalization), tra cứu user tối ưu, băm mật khẩu Bcrypt (cost >= 10), seed 3 vai trò chuẩn chữ thường (`student`, `instructor`, `admin`), và unique email index.
4. **`QA-AUTH-01` (Nguyễn Hữu Tài — QA/DevOps):** **`Done with evidence`**
   - **Evidence:** Pull Request [#71](https://github.com/edutrack-lms/edutrack-lms/pull/71) — Migration 001 → 002, tích hợp dịch vụ PostgreSQL trên GitHub Actions CI, tỷ lệ bao phủ mã nguồn Backend đạt **86.96%** (vượt chỉ tiêu NFR-08 >= 60%).
5. **`PM-REVIEW-01` (Trần Nguyễn Nhật Linh — PO/BA):** **`Done`**
   - **Evidence:** Đã rà soát hợp đồng OpenAPI 3.1, đối chiếu toàn vẹn yêu cầu nghiệp vụ và lập biên bản nghiệm thu tại văn bản này.

---

## 3. RANH GIỚI PHẠM VI & GIỚI HẠN KỸ THUẬT (BOUNDARIES & LIMITATIONS)

Để đảm bảo tính trung thực theo tiêu chuẩn kỹ nghệ phần mềm, nhóm ghi nhận rõ các giới hạn kiểm thử:
- **Kết quả kiểm thử thực tế:** **23/27 tests passed** trên CI.
- **4 tests ở trạng thái Pending (Skipped):** Nhóm **tuyệt đối không tính 4 test này là passed**. Đây là 4 test kiểm tra phân quyền sở hữu đối tượng chuyên sâu (Object-level Ownership: Giảng viên chỉ sửa Course của mình, Sinh viên chỉ xem bài nộp của mình). 
- **Lý do:** Các endpoint `/api/v1/courses` và `/api/v1/submissions` thuộc phạm vi nghiệp vụ của **Sprint 3** (Quản lý khóa học) và **Sprint 5** (Quiz). 4 test này sẽ được kích hoạt kiểm thử chính thức khi các endpoint tương ứng được triển khai.

---

## 4. KẾT LUẬN SPRINT REVIEW (CHECKPOINT C2)
- **Đánh giá chung:** Đạt toàn bộ mục tiêu Checkpoint C2 theo Kế hoạch thực thi.
- Phân hệ Xác thực & Phân quyền (Auth/RBAC) hoạt động ổn định, thông suốt từ Frontend đến Backend và Database, sẵn sàng làm nền tảng cho Sprint 3.