# BIÊN BẢN TỔNG KẾT & NGHIỆM THU SPRINT 4

- **Dự án:** EduTrack LMS
- **Sprint:** Sprint 4 (Video Streaming & Tiến độ học tập)
- **Người lập (PO/BA):** Trần Nguyễn Nhật Linh (M5)
- **Tình trạng:** Đạt đa số tiêu chí
- **Commit SHA tích hợp:** 1777fed8f659840d6aeebf6f8be44b55f4b4e050

---

## 1. SPRINT GOAL (MỤC TIÊU SPRINT)
Sinh viên (`student`) sau khi enroll hợp lệ có thể xem video bài giảng mượt mà, hệ thống tự động ghi nhận tiến độ định kỳ (mỗi 10s), tự động đánh dấu hoàn thành bài học khi xem đạt $\ge 90\%$ (thực thi quy tắc Sticky Completed), và mở lại tự động tua đúng vị trí cũ (Resume).

---

## 2. COMPLETED FEATURES & PR EVIDENCE

### 2.1 Backend (Quân — M2)
- **Tính năng hoàn thành:**
  - Khởi tạo / Cập nhật VideoAsset gắn với Bài họClient gửi payload chứa `videoAsset: { storageUrl, duration }` khi tạo hoặc cập nhật lesson; Backend thực hiện upsert vào bảng `video_assets` (hỗ trợ chuyển trạng thái `processing` → `ready`).ghtarrow$ `ready`).
  - Nhúng Video metadata vào Course Detail (`BE-VIDEO-02`): Lấy nguồn video từ `video_assets` (thay thế hoàn toàn `lessons.content_url` cũ theo Quyết định D1).
  - API Cập nhật tiến độ (`BE-PROGRESS-01`): Triển khai `POST /api/v1/lessons/{lessonId}/progress` nhận `{ watchedSeconds }`, hệ thống tự động đối chiếu với `duration` lấy từ database (`video_assets.duration`). Bắt lỗi `400 INVALID_PROGRESS` khi watchedSeconds > duration, chặn `403 Forbidden` đối với student chưa enroll (SEC-03).
  - Thực thi quy tắc Sticky Completed: Đánh dấu `completed = true` khi đạt mốc $\ge 90\%$, tua ngược không bị reset.
  - Nhúng dữ liệu tiến độ (`BE-PROGRESS-02`): Trả kèm object `progress` (`percent`, `completed`, `lastPosition`) trong `GET /api/v1/courses/{courseId}` cho sinh viên đã enroll theo Quyết định D2.
- **Bằng chứng (PRs đã merge trên `main`):**
  - PR [#98](https://github.com/edutrack-lms/edutrack-lms/pull/98), PR [#99](https://github.com/edutrack-lms/edutrack-lms/pull/99), [#100](https://github.com/edutrack-lms/edutrack-lms/pull/100), [#101](https://github.com/edutrack-lms/edutrack-lms/pull/101): Triển khai VideoAsset, Course Detail video metadata và Progress API.

### 2.2 Frontend (An — M1)
- **Tính năng hoàn thành:**
  - Trình phát Video Player (`FE-VIDEO-01` - UI-04): Điều khiển phát/dừng, thanh tiến độ, tự động tua tiếp (Resume) từ `lastPosition` lấy từ API.
  - Gửi tiến độ định kỳ (`FE-VIDEO-02`): Gọi ngầm `POST /api/v1/lessons/{lessonId}/progress` mỗi 10 giây khi phát video mà không làm giật lag giao diện.
  - Cập nhật trạng thái bài học trực quan: Chuyển icon bài học sang "Completed" ngay khi đạt mốc 90% và giữ nguyên trạng thái khi tua lùi.
  - Xử lý trạng thái video đang xử lý (`processing`) và thông báo yêu cầu enroll trước khi học.
- **Bằng chứng (PR đã merge trên `main`):**
  - PR [#104](https://github.com/edutrack-lms/edutrack-lms/pull/104): Hoàn thiện Video Player, Progress polling và Resume logic.

### 2.3 Database (Tú — M3)
- **Tính năng hoàn thành:**
  - Bổ sung migration mới `migrations/004_video_progress_constraints.sql` (commit `934e384`, theo dõi tại Issue #97) nhằm siết chặt tính toàn vẹn dữ liệu ở cấp độ Database:
    - Bổ sung ràng buộc `CHECK (duration > 0)` trên bảng `video_assets`.
    - Bổ sung ràng buộc `CHECK` trên bảng `lesson_progress`: đảm bảo nếu `completed = true` thì bắt buộc `percent >= 90`.
  - Tái sử dụng và nâng cấp các bảng đã có từ Sprint 1 (`video_assets`, `lesson_progress`, `watch_sessions`), không tạo lại bảng.
  - Lập tài liệu Architecture Decision Record (ADR) và hoàn tất đối chiếu schema/contract với OpenAPI (PR #96, Issue #90).
  - Phân định rõ trách nhiệm kỹ thuật: Ràng buộc DB chỉ kiểm tra tính hợp lệ của trạng thái dữ liệu; logic không giảm percent và cơ chế Completed Sticky vẫn do Backend chịu trách nhiệm xử lý.
- **Bằng chứng (PRs đã merge trên `main` & Test Evidence):**
  - PR [#96](https://github.com/edutrack-lms/edutrack-lms/pull/96): ADR và đối chiếu schema/contract đã được Quân review và merge.
  - PR [#102](https://github.com/edutrack-lms/edutrack-lms/pull/102) (Issue #97): Merge migration `004_video_progress_constraints.sql`.
  - Evidence kiểm thử độc lập của Tú (Issue #97): Chạy tuần tự chuỗi migration `001 → 004` trên môi trường DB test riêng, 9/9 test case kiểm tra CHECK constraint pass và rollback an toàn; chạy lại migration 004 thành công.
  - Xác nhận chéo từ Backend (Quân): Chạy thành công chuỗi migration `001 → 004` trên môi trường test của Quân (script constraint đạt 10/10 PASS và rollback); tích hợp migration 004 vào integration test resume tại PR #101 (CI commit `7dc97ef` pass).
- **Ranh giới & Lưu ý môi trường (Boundaries):**
  - Xác nhận chuỗi migration `001 → 004` đã được áp dụng và verify thành công trên môi trường DB test của Tú, môi trường test của Quân và **trên DB test của GitHub Actions CI QA** trước khi chạy Playwright.
  - Nhóm ghi nhận minh bạch: Môi trường **DB local riêng của máy Tài** và môi trường **DB dùng chung / staging** vẫn cần chạy kiểm tra xác nhận riêng, chưa tự động coi là đã pass trên hai môi trường đó.

### 2.4 QA & Testing (Tài — M4)
- **Tính năng hoàn thành & Phạm vi kiểm thử:**
  - Kiểm thử tự động API Progress: Xác nhận các ngưỡng biên 89% (Incomplete), 90% (Completed), 91% (Completed) qua API test suite.
  - Kiểm thử tự động luật Sticky Completed ở mức API: Gọi progress $\ge 90\%$ → Completed, gọi lại với giây nhỏ hơn → Vẫn giữ Completed.
  - Kiểm thử bảo mật đối tượng SEC-03: Sinh viên chưa enroll gọi API Progress bị chặn với mã `403 Forbidden`.
- **Bằng chứng & Hiện trạng CI (Commit `5595841`):**
  - PR [#103](https://github.com/edutrack-lms/edutrack-lms/pull/103), [#105](https://github.com/edutrack-lms/edutrack-lms/pull/105): Bộ test suite cho Video và Progress API.
  - **Kết quả CI Workflow Run (Head commit `d5fa43d`):**
    - Kiểm thử Backend API: Toàn bộ các ca test API Progress, VideoAsset và RBAC đều **PASSED** (0 failed).
    - Kiểm thử tích hợp UI (Player E2E): Đang ở trạng thái **SKIPPED / TODO** (nhóm ghi nhận rõ: các ca test skipped/TODO này **tuyệt đối không tính là đã nghiệm thu** trong Sprint 4).
    - CI Run Link: `https://github.com/edutrack-lms/edutrack-lms/actions` (Artifacts: `test-results`, `playwright-report`).

---

## 3. PHẠM VI DỜI SANG SPRINT 5 (DEFERRED SCOPE — QUYẾT ĐỊNH D3)
Theo đúng thỏa thuận tại Sprint 4 Plan v3 và Contract Freeze:
- **Hạng mục dời:** Tính % hoàn thành toàn khóa học (FR-16) và các màn hình Dashboard (FR-17, FR-18, UI-08).
- **Lý do:** Tập trung 100% tài nguyên để tối ưu độ mượt của luồng phát video, cơ chế heartbeat mỗi 10s và tính toàn vẹn của dữ liệu `lesson_progress` trước khi dùng dữ liệu này tổng hợp thành các chỉ số phân tích phức tạp.

---

## 4. CHECKPOINT C4 VERIFICATION
- [x] API Video & Progress hoạt động chính xác theo contract (D1, D2).
- [x] Backend thực thi đúng luật Sticky Completed (>= 90%) và bảo mật SEC-03 (PR #98–#101, #103, #105 pass).
- [x] Database Migration 001–004 đã chạy thành công trên CI và môi trường test.
- [ ] **Chờ nghiệm thu tích hợp E2E:** Tính năng phát video và tự động Resume thực tế trên giao diện Video Player (đang chờ hoàn thiện ma trận Player E2E).