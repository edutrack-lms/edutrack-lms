# BIÊN BẢN TỔNG KẾT & NGHIỆM THU SPRINT 5

- **Dự án:** EduTrack LMS
- **Sprint:** Sprint 5 (Quiz Engine, Chấm điểm tự động & Tiến độ / Dashboard cơ bản)
- **Người lập (PO/BA):** Trần Nguyễn Nhật Linh (M5)
- **Tình trạng:** Triển khai lõi đã tích hợp, còn hoàn thiện QA và hồ sơ nghiệm thu (Chưa chốt toàn bộ Sprint 5 hay Checkpoint C4 đạt)
- **Commit SHA tích hợp trên main:** `bcbdf9a2330ed1c96032e8d0dea49997cbd393f0` (Merge PR #130, #133, #134)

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
  - Tích hợp trên `main` mốc PR #129 đạt **204 passed** (CI Run #39828486285); mốc hiện tại `bcbdf9a` (Run #40167641977) đạt **207 passed / 0 failed / 0 skipped**.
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
  - Ngày seed gốc giữ trạng thái "chưa xác minh". Phần còn chờ đối với C4 là hoàn thiện test tự động #132 và QA độc lập của Tài trên Neon.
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
  - Phần còn lại của Issue #116: Chờ Tài hoàn tất chạy kiểm thử và xác minh runtime độc lập trên máy Tài.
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
  - 
### 2.4 QA & Testing (Tài — M4)
- **Tiến độ đã ghi nhận trên `main` (Mốc `bcbdf9a`):**
  - Đã merge đầy đủ các PR kiểm thử: PR #118, #121, #123, PR #130 (QZ-REV-05), PR #133 (regression latest/best), PR #134 (edge cases PG-20 và **đã dọn sạch 4 placeholder skip**).
  - Số liệu CI chính thức (Run #40167641977 tại PR #136): **Backend 207 passed / 0 failed / 0 skipped**; **Frontend 30 passed**; **Playwright 111 passed / 0 skipped**. (Lưu ý: Run #39828486285 tại mốc PR #129 với số liệu 204/111/4 skip được lưu làm nhãn lịch sử).
- **Phần bổ sung còn chờ:**
  - PR #132 (Head `5f6f68e`): Đã sửa lỗi biên 108s và điểm đọc seed cũ; đang khắc phục lỗi timeout 2/3 lượt tại POST 0 do race condition khi seek trước khi merge.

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
- [ ] **Checkpoint C4 chuyển tiếp (Issue #33 còn MỞ):** Chưa nghiệm thu dứt điểm. Gói CDN của An (ref `2c04ac6`) đã đạt; còn chờ Tài khắc phục lỗi timeout/race condition tại PR #132 và hoàn tất QA độc lập trên Neon.
- [ ] **QA tổng hợp (Issue #37 còn MỞ):** Đã merge #130, #133, #134 (đã dọn 4 placeholder skip); chờ hoàn tất #132 để đóng issue.
- [ ] **Hồ sơ tích hợp Neon (Issue #116 còn MỞ):** Chờ Tài hoàn tất xác minh runtime role độc lập trên máy Tài.

---

## 4. HẠNG MỤC CHUYỂN TIẾP SANG SPRINT 6
1. **Video Analytics nâng cao:** Biểu đồ tương tác (Chart.js/Recharts), phân tích điểm rơi (Drop-off point), tổng thời gian xem (Watch time).
2. **Audit Log & AnalyticsSnapshot (DB-AUDIT-01):** Lưu trữ định kỳ chỉ số lớp học.
*(Lưu ý: Các ca test PG-20, dropped enrollment và video processing đã có test thay thế trên main qua PR #134, không chuyển sang Sprint 6 nữa).*