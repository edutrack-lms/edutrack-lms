# BIÊN BẢN TỔNG KẾT & NGHIỆM THU SPRINT 5

- **Dự án:** EduTrack LMS
- **Sprint:** Sprint 5 (Quiz Engine, Chấm điểm tự động & Tiến độ / Dashboard cơ bản)
- **Người lập (PO/BA):** Trần Nguyễn Nhật Linh (M5)
- **Tình trạng:** Triển khai lõi đã tích hợp, còn hoàn thiện QA và hồ sơ nghiệm thu (Chưa chốt toàn bộ Sprint 5 hay Checkpoint C4 đạt)
- **Commit SHA tích hợp trên main:** `48121b3b5031a5cf0274ae39625a54c857f18cc4` (PR #129)

---

## 1. SPRINT GOAL (MỤC TIÊU SPRINT)
Xây dựng Quiz Engine hoàn chỉnh (chấm điểm tự động < 1s, hỗ trợ câu hỏi đơn và nhiều lựa chọn, kiểm soát quota lượt làm bài, chống gian lận và rò rỉ đáp án, thực thi giao dịch ACID với Migration 005). Đồng thời tiếp nhận và hoàn thiện tính năng tính % tiến độ khóa học (FR-16), màn hình Student Dashboard (FR-17) và Instructor Dashboard (FR-18) dời từ Sprint 4; nghiệm thu dứt điểm Checkpoint C4 (Player E2E).

---

## 2. COMPLETED FEATURES & PR EVIDENCE

### 2.1 Backend (Quân — M2)
- **Tính năng hoàn thành:**
  - Xây dựng Quiz Engine đầy đủ vòng đời `IN_PROGRESS -> SUBMITTED`: chấm điểm tự động tức thì, hỗ trợ Multiple-Choice chấm theo cơ chế all-or-nothing (chọn đúng toàn bộ mới có điểm, chọn thêm đáp án sai được 0 điểm).
  - Quản lý Quota (`maxAttempts` tính cả lần đầu): từ chối `403 ATTEMPTS_EXHAUSTED` khi hết lượt.
  - Chống nộp trùng và khóa bài nộp: nộp lại cùng attempt + cùng đáp án trả kết quả cũ (idempotency); nộp đáp án khác trả `409 SUBMISSION_LOCKED`.
  - Bảo mật đề thi và đáp án: khóa đề `409 QUIZ_LOCKED` khi đã có bài nộp; chỉ mở đáp án (`answersRevealed = true`) khi đã từng đạt hoặc hết lượt và không còn attempt active.
  - API Course Progress (`BE-COURSE-PROGRESS`): tính % dựa trên bài bắt buộc (0/25/50/75/100%), tự động hoàn thành Enrollment khi đạt 100%.
  - API Dashboard: `GET /api/v1/me/courses` (trả về latest quiz score) và `GET /api/v1/courses/{id}/analytics` (tính metrics dựa trên best quiz score và mẫu số cặp student/quiz đã nộp bài).
  - Cấu hình kết nối Neon PostgreSQL qua WebSocket pool kết hợp fallback local pool.
- **Bằng chứng (PRs đã merge trên `main`):**
  - PR #109: Triển khai toàn bộ Quiz Engine, Progress và Dashboard APIs.
  - PR #124, #125, #127: Cấu hình DB pool dùng chung, tài liệu quyền runtime role trên Neon.
  - Quiz Engine: Chấm điểm tự động chức năng pass (mục tiêu thiết kế < 1s, chưa có bài đo benchmark tải cụ thể); hỗ trợ Multiple-Choice all-or-nothing; kiểm soát quota `maxAttempts`.
    - Khóa đề thi và bảo vệ lịch sử: Khóa đề thi (`409 QUIZ_LOCKED`) ngay **sau attempt đầu tiên** (kể cả chưa submit); không cho phép sửa đề hoặc xóa cha làm mất lịch sử thi.
    - Số liệu kiểm thử Backend: Mốc PR #109 đạt 202 passed (local/isolated test); tích hợp trên `main` mốc PR #129 / PR #136 (CI run #40081825837) đạt **204 passed / 0 failed / 0 skipped**.
### 2.2 Frontend (An — M1)
- **Tính năng hoàn thành:**
  - Giao diện Quiz Player (`FE-QUIZ-01`): hỗ trợ linh hoạt Radio (Single choice) và Checkbox (Multiple choice); **không hiển thị timer / không deadline** theo đúng cam kết trải nghiệm học tập không áp lực.
  - Giao diện Quiz Result: đọc trạng thái `passed` trực tiếp từ backend (không tự suy luận từ điểm làm tròn); chỉ hiển thị đáp án khi `answersRevealed = true`; khóa toàn bộ ô chọn khi đã nộp.
  - Student Dashboard (`FE-PROGRESS-01` - UI-01): hiển thị danh sách khóa học kèm thanh tiến độ CSS và điểm quiz nộp gần nhất.
  - Instructor Analytics Dashboard (UI-08): kết xuất danh sách học viên, tiến độ và các chỉ số (Average Score, Pass Rate) bằng HTML/CSS thuần mượt mà.
  - Tích hợp và nghiệm thu độc lập trên cloud database Neon: hoàn tất kiểm thử trình duyệt thực tế các luồng Editor, Quiz, Player (mốc 90%, pause/resume, retry khi mất mạng) ngày 22/10/2026.
- **Bằng chứng nghiệm thu Frontend** (An bàn giao):
    - Gói ngày 22/10 (MP4 localhost 120s): Đạt 107s incomplete, 108s complete, seek back 20s/reload giữ sticky.
    - Gói bổ sung CDN (ref `f330880`, 11/11 checksums và 3 ảnh đã review): Chấp nhận các bước 41/46 incomplete, lỗi 1 POST và retry 42/46 complete thành công. Còn chờ: Evidence CDN tua ngược/reload sticky và kiểm thử Neon độc lập của Tài.
    - Ngày seed gốc giữ trạng thái "chưa xác minh".
### 2.3 Database (Tú — M3)
- **Tính năng hoàn thành:**
  - Triển khai `migrations/005_quiz_engine.sql`:
    - Tạo bảng liên kết `answer_options`, bổ sung cột `questions.type` ('single'/'multiple').
    - Nâng cấp và backfill dữ liệu cũ từ `selected_option_id` sang `answer_options` an toàn.
    - Thiết lập Partial Unique Index đảm bảo mỗi sinh viên chỉ có tối đa 1 active attempt trên 1 quiz.
    - Bổ sung 5 check constraints: điểm số câu hỏi (`points > 0`), điểm submission (0–100), `max_attempts >= 1`.
  - Đảm bảo tính nhất quán Transaction ACID khi nộp bài: lưu answers, options, submission score, lesson_progress và enrollment trong 1 transaction duy nhất; rollback 100% khi phát sinh lỗi.
  - Xây dựng công cụ seed demo fixtures (`scripts/seed-sprint5-demo.js`) phục vụ kiểm thử lặp lại.
  - Tiếp nhận và bảo toàn dữ liệu Neon sau đợt verify ngày 20/10.
- **Bằng chứng & Nghiệm thu Database (Tú — M3):**
  - Migration 005 (`005_quiz_engine.sql`) và 2 regression test ACID rollback đã merge trên `main`. Issue #36 đã đóng theo đúng AC.
  - Snapshot quyền Database: Quân đã chính thức chấp nhận snapshot của Tú tại Issue #116 (comment 6372580173, đạt 18/18 checks, baseline quyền READ ONLY 13 bảng và timezone fingerprint khớp với An). Không yêu cầu Tú bổ sung snapshot nữa.
  - Phần còn lại của Issue #116: Chờ Tài hoàn tất chạy kiểm thử và xác minh runtime độc lập trên máy Tài.
### 2.4 QA & Testing (Tài — M4)
- **Tiến độ đã ghi nhận trên `main` (Mốc `48121b3`):**
  - Đã merge bộ test API Quiz/Progress/Video và Browser E2E Quiz/Editor/Dashboard (PR #118, #121, #123).
    - Đóng Issue #41 theo AC công thức tiến độ bài bắt buộc (0/25/50/75/100%).
    - Đóng Issue #112 giải quyết lỗi resume cụ thể của Player.
    - Số liệu CI chính thức (Run #39828486285 tại PR #129): **Backend 204 passed / 0 failed / 0 skipped**; **Playwright 111 passed / 4 skipped**; Frontend unit tests 30 passed.
- **Các phần bổ sung đang hoàn thiện (Chưa merge vào `main`):**
  - PR #130: Test QZ-REV-05 (mở đáp án khi từng đạt dù lần sau trượt) — Quân đã duyệt, chờ merge.
  - PR #132: Kiểm thử Browser Player Sticky/Completion — **Tài đang sửa test** do assertion chưa bắt đúng lần lưu mới (DB giữ last_position=110 từ seed).
  - PR #133: Regression API latest/best qua 3 attempts — Chờ merge.
  - PR #134: Test edge cases PG-20 — Chờ dọn 4 placeholder skip.

---

## 3. CHECKPOINT C5 VERIFICATION
### 3.1 Các hạng mục ĐÃ NGHIỆM THU (Core Features):
- [x] Quiz Engine hoạt động chính xác theo contract OpenAPI; nộp bài chấm tự động (hiệu năng < 1s là mục tiêu thiết kế, chức năng đạt).
- [x] Multiple-choice thực thi đúng luật all-or-nothing; nộp bài rỗng tính 0 điểm; điểm thực $\ge 60$ đạt (`passed: true`).
- [x] Khóa đề thi sau attempt đầu tiên (`409 QUIZ_LOCKED`), bảo vệ đáp án theo `answersRevealed`.
- [x] Database Migration 005 và Transaction ACID rollback hoàn chỉnh (#36 đã đóng). Snapshot quyền Tú đã được duyệt (#116).
- [x] Dashboard học viên (My Courses/latest score) và giảng viên (analytics/best score) hiển thị đúng số liệu cơ bản qua CSS thuần.
- [x] Đặc tả At-risk rule đã merge (#38 đã đóng).

### 3.2 Các hạng mục CÒN MỞ & ĐANG THEO DÕI (Open Items):
- [ ] **Checkpoint C4 chuyển tiếp (Issue #33 còn MỞ):** Chưa nghiệm thu dứt điểm. Đã merge PR #113, #121 và evidence bước đầu của An; còn chờ Tài sửa test PR #132 (sửa biên 108s và seek race) cùng evidence CDN tua ngược/reload sticky.
- [ ] **QA tổng hợp & Dọn dẹp test (Issue #37 còn MỞ):** Đã merge PR #130 (QZ-REV-05) và PR #134; còn chờ PR #133 và dọn 4 placeholder skip trong Playwright.
- [ ] **Hồ sơ tích hợp Neon (Issue #116 còn MỞ):** Chờ Tài chạy kiểm thử và xác minh runtime độc lập trên máy Tài.
---

## 4. HẠNG MỤC CHUYỂN TIẾP SANG SPRINT 6
1. **Video Analytics nâng cao:** Biểu đồ tương tác (Chart.js/Recharts), phân tích điểm rơi (Drop-off point), tổng thời gian xem (Watch time).
2. **Audit Log & AnalyticsSnapshot (DB-AUDIT-01):** Lưu trữ định kỳ chỉ số lớp học.
3. **Hoàn thiện các test case phụ còn skip:** PG-20 (các duration đặc thù), enrollment dropped, video processing.