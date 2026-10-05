# BIÊN BẢN TỔNG KẾT & NGHIỆM THU SPRINT 3

- **Dự án:** EduTrack LMS
- **Sprint:** Sprint 3 (Quản lý Khóa học & Đăng ký học)
- **Người lập (PO/BA):** Trần Nguyễn Nhật Linh (M5)
- **Tình trạng:** Sẵn sàng đóng sau khi cập nhật evidence QA

---

## 1. SPRINT GOAL (MỤC TIÊU SPRINT)
Xây dựng và tích hợp chức năng quản lý Course, Module, Lesson, Enrollment, đồng thời hoàn thiện frontend course flow và kiểm thử các business rules BR-01, BR-02.

---

## 2. COMPLETED FEATURES & PR EVIDENCE

### 2.1 Backend (Quân — M2)
- **Tính năng hoàn thành:**
  - API CRUD Khóa học (Course), Chương (Module), Bài học (Lesson).
  - API Đăng ký học (Enrollment API).
  - Xác thực quyền sở hữu của giảng viên (Course Ownership validation — BR-07, SEC-04).
  - Middleware kiểm tra quyền RBAC và xử lý lỗi chuẩn `{ code, message, requestId }`.
- **Bằng chứng (PRs đã merge trên `main`):**
  - PR [#79](https://github.com/edutrack-lms/edutrack-lms/pull/79): Backend Course CRUD API.
  - PR [#80](https://github.com/edutrack-lms/edutrack-lms/pull/80): Backend Enrollment API & Ownership enforcement.

### 2.2 Frontend (An — M1)
- **Tính năng hoàn thành:**
  - Giao diện Danh mục khóa học (Course Catalog UI-02): chỉ hiển thị khóa học `PUBLISHED` (BR-01).
  - Giao diện Chi tiết khóa học (Course Detail UI-03): hiển thị outline bài giảng và nút Enroll (BR-02).
  - Giao diện Biên tập nội dung giảng viên (Instructor Content Editor UI-07).
  - Tích hợp luồng Enrollment từ Client-side.
- **Bằng chứng (PR đã merge trên `main`):**
  - PR [#78](https://github.com/edutrack-lms/edutrack-lms/pull/78): Frontend Course Flow (Catalog, Detail, Editor, Enroll).

### 2.3 Database (Tú — M3)
- **Tính năng hoàn thành:**
  - Khởi tạo bảng `courses`, `modules`, `lessons`, `enrollments`.
  - Thiết lập khóa ngoại và toàn vẹn tham chiếu (Cascade/Restrict).
  - Ràng buộc duy nhất `UNIQUE (student_id, course_id)` chống đăng ký trùng lặp.
  - Quản lý migration chạy tuần tự: `001 -> 002 -> 003`.
- **Bằng chứng (PRs đã merge trên `main`):**
  - PR [#76](https://github.com/edutrack-lms/edutrack-lms/pull/76): Migration 003 Course & Enrollment schema.
  - PR [#77](https://github.com/edutrack-lms/edutrack-lms/pull/77): DB Constraints & foreign key validation.

### 2.4 QA & Testing (Tài — M4)
*(Đang cập nhật evidence từ Issue #28)*
- Test cases Course CRUD & Enrollment API.
- Tự động hóa kiểm thử BR-01 (ẩn khóa học DRAFT trên Catalog).
- Tự động hóa kiểm thử BR-02 (chặn xem bài học khi chưa enroll).
- Tỷ lệ bao phủ kiểm thử (Coverage) module Course/Enrollment: đạt `>= 60%` (NFR-08).

---

## 3. CHECKPOINT C3 VERIFICATION
- [x] Đăng nhập & phân quyền RBAC hoạt động ổn định.
- [x] Giảng viên tạo được Course, Module, Lesson.
- [x] Sinh viên tìm được khóa học PUBLISHED và bấm Enroll thành công.
- [x] Toàn bộ luồng nghiệp vụ chạy thông suốt End-to-End từ Frontend đến Backend và Database.
