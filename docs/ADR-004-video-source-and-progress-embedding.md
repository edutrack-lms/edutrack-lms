# ADR-004: Nguồn dữ liệu video và vị trí trả về lesson progress

**Trạng thái:** Accepted
**Ngày:** Sprint 4, sau khi Linh xác nhận D1/D2/D3
**Người ghi:** Tú (Database/Security)
**Liên quan:** Sprint4_plan.md mục 0 (D1, D2), PR #83, PR #89, Issue #90, PR #96, PR #102 (đã merge)

## 1. Bối cảnh

Trước Sprint 4, schema có 2 khả năng chứa thông tin video cho một lesson:
- `lessons.content_url` (cột tồn tại từ thiết kế ban đầu nhưng chưa được dùng chính thức).
- `video_assets.storage_url` (bảng riêng, tạo từ Sprint 1, có `lesson_id` UNIQUE — quan hệ 1-1 với `lessons`).

Tương tự, dữ liệu tiến độ xem (`lesson_progress`) có thể được expose qua một endpoint `GET` riêng, hoặc nhúng thẳng vào response của `GET /api/v1/courses/{courseId}`.

## 2. Quyết định

**D1 — Nguồn video:** Sử dụng bảng `video_assets` làm nguồn dữ liệu chính thức duy nhất.
- **Lưu ý về Migration 003**: Cột `lessons.content_url` (được sinh ra từ file `migrations/003_course_content_fields.sql`) **không được dùng** cho mục đích phát video để tránh nhầm lẫn.

**D2 — Vị trí trả progress:** Tiến độ xem (`percent`, `completed`, `lastPosition`) của student hiện tại được nhúng trực tiếp vào response của `GET /api/v1/courses/{courseId}` (trong `findCourseWithContent()`). **Quyết định: Không tạo endpoint `GET` progress riêng lẻ.**
- **Quy tắc phân quyền (Role-based)**:
  - Chỉ student đang đăng nhập và có enrollment `active` hoặc `completed` mới nhận được progress của chính mình (Trạng thái enrollment `dropped` không được tính là quyền truy cập hợp lệ).
  - Nếu người gọi API là Owner hoặc Admin của khóa học, API sẽ trả về `progress: null` (vì Instructor/Admin không có tiến độ học tập).

## 3. Lý do

- **D1:** `video_assets` đã được thiết kế từ Sprint 1 đúng cho mục đích này — tách biệt metadata video (storage, duration, status xử lý) khỏi bảng `lessons`, tránh các cột luôn NULL khi `lesson.type != 'video'` (đã giải thích trong ERD Sprint 1, mục chuẩn hóa 3NF). Dùng `lessons.content_url` song song sẽ tạo 2 nguồn sự thật (data duplication), dễ lệch dữ liệu.
- **D2:** Student luôn cần xem course detail trước khi xem video (qua enroll). Nhúng progress vào cùng 1 response giúp **giảm số lượt gọi API và nhu cầu ghép hai response phía client** (lưu ý: việc nhúng dữ liệu không tự bảo đảm snapshot nhất quán khi có cập nhật đồng thời).

## 4. Schema hiện có và Constraint bổ sung

Đối chiếu với yêu cầu BE-VIDEO-01, BE-VIDEO-02, BE-PROGRESS-01, BE-PROGRESS-02:

| Bảng | Cột liên quan | Đã có từ | Đáp ứng yêu cầu Sprint 4 |
|---|---|---|---|
| `video_assets` | `lesson_id` (UNIQUE FK), `storage_url`, `duration`, `status` (`processing`\|`ready`\|`failed`) | `001_init_schema.sql` | ✅ Đủ cho upsert `ON CONFLICT (lesson_id) DO UPDATE`, đủ cho chuyển trạng thái `processing → ready` |
| `lesson_progress` | `student_id`, `lesson_id`, `percent`, `completed`, `last_position`, `updated_at`, UNIQUE(`student_id`,`lesson_id`) | `001_init_schema.sql` | ✅ Đủ cho upsert tiến độ, ràng buộc UNIQUE đảm bảo mỗi student chỉ có 1 bản ghi tiến độ hiện hành cho mỗi lesson (đúng yêu cầu SRS 8.2 đã ghi từ Sprint 1) |
| `watch_sessions` | — | `001_init_schema.sql` | Không dùng ở Sprint 4 (Linh chốt log-only, chưa ghi DB) — bảng vẫn giữ nguyên, không xóa, dự phòng Sprint sau |

- **Schema 001–003 đủ để bắt đầu triển khai chức năng Sprint 4.**
- **Migration 004** (trong PR [#102](https://github.com/edutrack-lms/edutrack-lms/pull/102) - đã merge) là phần hardening bổ sung, không phải điều kiện block để bắt đầu backend.
- Ràng buộc DB `CHECK (NOT completed OR percent >= 90)` chỉ kiểm tra tính hợp lệ của một trạng thái, nó không tự thực thi việc chuyển đổi `completed=true`. Logic đảm bảo `percent` không giảm và `completed` sticky vẫn hoàn toàn do service của Backend xử lý.

## 5. Hệ quả / Triển khai

- Backend (API) sẽ **truy vấn/liên kết theo `lesson_id` và `student_id`** (có thể dùng JOIN hoặc batch query tùy ý để tối ưu hiệu năng).
- **Quy tắc trả về Video Metadata & Status:**
  - **Với nhóm có quyền đọc (Owner/Admin và Student có enrollment active/completed):**
    - Nhóm Owner/Admin sẽ nhận `progress: null` nhưng **vẫn đọc được video metadata**.
    - Asset `ready` ➔ Trả về object metadata (`videoAsset.storageUrl`, `videoAsset.duration`), `videoStatus: "ready"`.
    - Asset `processing` ➔ `videoAsset: null`, `videoStatus: "processing"`.
    - Asset `failed` ➔ `videoAsset: null`, `videoStatus: "failed"`.
    - Không có asset hoặc lesson không phải video ➔ `videoAsset: null`, `videoStatus: null`.
    - *Lưu ý: Tuyệt đối không expose `storageUrl` khi processing/failed và không fallback sang `lessons.content_url`.*
  - **Với khách (Guest) hoặc user không có quyền đọc nội dung (Enrollment dropped / chưa mua):**
    - Chỉ trả về outline công khai **khi khóa học đã được publish (không áp dụng cho course draft)**. Không expose video metadata hay status riêng tư (`videoAsset: null`, `videoStatus: null`).

## 6. Kết quả đối chiếu Contract & Schema (Đã xác nhận)

- OpenAPI đã được M2 cập nhật tại PR #89.
- Cấu trúc Database (bảng `video_assets`, `lesson_progress`) và các file migrations (`001`, `002`, `003`) đã được M3 verify thành công, tương thích hoàn toàn với Contract mới.
- **Link Evidence Database**: Xem chi tiết bằng chứng schema tại [Issue #90](https://github.com/edutrack-lms/edutrack-lms/issues/90) và [PR #102](https://github.com/edutrack-lms/edutrack-lms/pull/102).