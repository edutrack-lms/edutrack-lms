# BIÊN BẢN TỔNG KẾT & NGHIỆM THU SPRINT 5

- **Dự án:** EduTrack LMS
- **Sprint:** Sprint 5 (Quiz Engine, Chấm điểm tự động & Tiến độ / Dashboard cơ bản)
- **Người lập (PO/BA):** Trần Nguyễn Nhật Linh (M5)
- **Tình trạng:** Triển khai lõi đã tích hợp, còn hoàn thiện QA và hồ sơ nghiệm thu (Chưa chốt toàn bộ Sprint 5 hay Checkpoint C4 đạt)
- **Commit SHA tích hợp trên main:** `8c4ebbed67572d66ae8c4714edd2256a46c7fc5b` (Merge PR #130, #132, #133, #134, #135, #137)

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
- **Bằng chứng & Số liệu Backend:**
  - PR #109: Triển khai Quiz Engine, Course Progress, Dashboard APIs (Mốc PR #109 đạt 202 passed tại local/isolated test).
  - Số liệu kiểm thử Backend: Mốc PR #109 đạt 202 passed; mốc PR #129 đạt 204 passed; mốc hiện tại `8c4ebbe` (CI Run #40367457519) đạt **208 passed / 0 failed / 0 skipped**; Frontend 30 passed; Playwright đạt **115 passed / 0 failed / 0 skipped**.
  - Khóa đề thi (`409 QUIZ_LOCKED`): Nội dung đề thi, câu hỏi và đáp án bị khóa hoàn toàn **ngay sau khi phát sinh attempt đầu tiên** (kể cả khi attempt đang `in_progress`), không cho phép sửa đề hoặc xóa nội dung cha làm mất lịch sử thi.
  - Chấm điểm tự động: Chức năng nộp và chấm điểm pass 100%; tiêu chí phản hồi < 1.0s là mục tiêu thiết kế (chưa đo kiểm tải hiệu năng chính thức).

### 2.2 Frontend (An — M1)

- **Tính năng hoàn thành:**
  - Giao diện Quiz Player (`FE-QUIZ-01`): hỗ trợ linh hoạt Radio (Single choice) và Checkbox (Multiple choice); **không hiển thị timer / không deadline** theo đúng cam kết trải nghiệm học tập không áp lực.
  - Giao diện Quiz Result: đọc trạng thái `passed` trực tiếp từ backend (không tự suy luận từ điểm làm tròn); chỉ hiển thị đáp án khi `answersRevealed = true`; khóa toàn bộ ô chọn khi đã nộp.
  - Student Dashboard (`FE-PROGRESS-01` - UI-01): hiển thị danh sách khóa học kèm thanh tiến độ CSS và điểm quiz nộp gần nhất.
  - Instructor Analytics Dashboard (UI-08): kết xuất danh sách học viên, tiến độ và các chỉ số (Average Score, Pass Rate) bằng HTML/CSS thuần mượt mà.
  - Tích hợp và nghiệm thu độc lập trên cloud database Neon: hoàn tất kiểm thử trình duyệt thực tế các luồng Editor, Quiz, Player (mốc 90%, pause/resume, retry khi mất mạng) ngày 22/10/2026.
- **Bằng chứng nghiệm thu Frontend (An bàn giao):**
  - Gói ngày 22/10 (MP4 localhost 120s): Đạt 107s incomplete, 108s complete, seek back 20s/reload giữ sticky.
  - Gói CDN ngày 25/10 (ref `2c04ac6`, 14/14 checksums, 9 JSON/README và 4 PNG đã đối chiếu): Đạt POST 42s complete; POST 20s mới giữ nguyên sticky; GET/reload khôi phục đúng vị trí 20s, DB khớp dữ liệu.
  - #132 đã merge (`main` `8c4ebbe`); evidence Player/runtime của Tài trên Neon đã được Quân đối chiếu và chấp nhận tại [Issue #116 comment 6448195510](https://github.com/edutrack-lms/edutrack-lms/issues/116#issuecomment-6448195510).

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
  - Migration 005 (`005_quiz_engine.sql`) và các test ACID rollback đã merge trên `main`. Issue #36 đã đóng theo đúng AC.
  - Snapshot quyền Database: Quân đã chấp nhận snapshot của Tú tại Issue #116 (comment 6372580173, đạt 18/18 checks, baseline và timezone fingerprint khớp với An).
  - Làm rõ cơ chế quyền: Script checker chạy transaction READ ONLY để đối soát an toàn, còn runtime role thực tế có đầy đủ quyền DML trên 13 bảng (không phải role chỉ đọc). Không yêu cầu Tú bổ sung snapshot.
  - Phần còn lại của Issue #116: Snapshot quyền của Tú (18/18 checks) và evidence runtime của Tài đã được Quân đối chiếu và chấp nhận tại [Issue #116 comment 6448195510](https://github.com/edutrack-lms/edutrack-lms/issues/116#issuecomment-6448195510); Issue #116 hiện mở để Quân chốt kết luận và thực hiện đóng issue.

### 2.4 QA & Testing (Tài — M4)

- **Tiến độ đã ghi nhận trên `main` (Mốc `f4b69c6`):**
  - Đã merge đầy đủ các PR kiểm thử: PR #118, #121, #123, PR #130 (QZ-REV-05), PR #133 (regression latest/best), PR #134 (edge cases PG-20 và **đã dọn sạch 4 placeholder skip**).
  - Đóng Issue #41 theo AC công thức tiến độ bài bắt buộc (0/25/50/75/100%).
  - Đóng Issue #112 giải quyết lỗi resume cụ thể của Player.
  - **Số liệu CI cập nhật:**
    - CI Run #40301148942 (merge `01aad57` với `main` `f4b69c6`): **Backend 208 passed / 0 failed / 0 skipped**; **Frontend 30 passed**; **Playwright 111 passed / 0 failed / 0 skipped** (đã tích hợp các dòng AUTH03/SUB04/SUB06 từ #135).
    - *(Nhãn lịch sử các lần chạy trước: Run #39828486285 tại mốc PR #129 đạt 204/111/4 skip; Run #40167641977 đạt 207 passed)*.
- **Nghiệm thu Player E2E & Runtime Neon của Tài:**
  - PR [#132](https://github.com/edutrack-lms/edutrack-lms/pull/132) đã merge vào `main` (`8c4ebbe`).
  - **Evidence Player/runtime của Tài trên Neon đã được Quân đối chiếu và chấp nhận** tại [Issue #116 comment 6448195510](https://github.com/edutrack-lms/edutrack-lms/issues/116#issuecomment-6448195510). Giữ rõ giới hạn: thiếu ảnh riêng payload/status 107/108 (không yêu cầu chạy lại hoặc cấp thêm student). Ngày seed gốc vẫn giữ trạng thái "chưa xác minh".
  
---

## 3. CHECKPOINT C5 VERIFICATION & PHÂN ĐỊNH RANH GIỚI

### 3.1 Các hạng mục ĐÃ NGHIỆM THU (Core Features):

- [x] Quiz Engine hoạt động chính xác theo contract OpenAPI; nộp bài chấm tự động (hiệu năng < 1s là mục tiêu thiết kế).
- [x] Multiple-choice all-or-nothing; nộp bài rỗng tính 0 điểm; điểm thực $\ge 60$ đạt (`passed: true`).
- [x] Khóa đề thi ngay sau attempt đầu tiên (`409 QUIZ_LOCKED`), bảo vệ đáp án theo `answersRevealed`.
- [x] Database Migration 005 và Transaction ACID rollback hoàn chỉnh (#36 đã đóng). Snapshot quyền Tú đã được duyệt (#116).
- [x] Dashboard học viên (My Courses) và giảng viên (analytics) hiển thị đúng số liệu cơ bản qua CSS thuần.
- [x] Đặc tả At-risk rule đã merge (#38 đã đóng).

### 3.2 Các hạng mục CÒN MỞ & ĐANG THEO DÕI (Open Items):

- [ ] **Checkpoint C4 chuyển tiếp (Issue #33 còn MỞ):** Evidence Player/runtime của Tài trên Neon đã được Quân đối chiếu và chấp nhận tại [Issue #116 comment 6448195510](https://github.com/edutrack-lms/edutrack-lms/issues/116#issuecomment-6448195510); Issue #33 hiện mở để Quân chốt kết luận và thực hiện đóng issue.
- [ ] **QA tổng hợp (Issue #37 còn MỞ):** Đã merge đầy đủ #130, #132, #133, #134, #135, #137 (Playwright đạt 115 pass / 0 skip); evidence QA đã được Quân đối chiếu và chấp nhận; Issue #37 hiện mở để Quân chốt kết luận và thực hiện đóng issue.
- [ ] **Hồ sơ tích hợp Neon (Issue #116 còn MỞ):** Snapshot của Tú (18/18 checks) và evidence runtime của Tài đã được Quân đối chiếu và chấp nhận tại comment 6448195510; Issue #116 hiện mở để Quân chốt kết luận và thực hiện đóng issue.

---

## 4. HẠNG MỤC CHUYỂN TIẾP SANG SPRINT 6

1. **Video Analytics nâng cao:** Biểu đồ tương tác (Chart.js/Recharts), phân tích điểm rơi (Drop-off point), tổng thời gian xem (Watch time).
2. **Audit Log & AnalyticsSnapshot (DB-AUDIT-01):** Lưu trữ định kỳ chỉ số lớp học.

*(Lưu ý: Các ca test PG-20, dropped enrollment và video processing đã có test thay thế trên main qua PR #134, không chuyển sang Sprint 6 nữa).*