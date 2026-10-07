# ADR-004: Nguồn dữ liệu video và vị trí trả về lesson progress

**Trạng thái:** Accepted
**Ngày:** Sprint 4, sau khi Linh xác nhận D1/D2/D3
**Người ghi:** Tú (Database/Security)
**Liên quan:** Sprint4_plan.md mục 0 (D1, D2), PR #83

## 1. Bối cảnh

Trước Sprint 4, schema có 2 khả năng chứa thông tin video cho một lesson:
- `lessons.content_url` (cột tồn tại từ thiết kế ban đầu nhưng chưa được dùng chính thức).
- `video_assets.storage_url` (bảng riêng, tạo từ Sprint 1, có `lesson_id` UNIQUE — quan hệ 1-1 với `lessons`).

Tương tự, dữ liệu tiến độ xem (`lesson_progress`) có thể được expose qua một endpoint `GET` riêng, hoặc nhúng thẳng vào response của `GET /api/v1/courses/{courseId}`.

## 2. Quyết định

**D1 — Nguồn video:** `video_assets.storage_url` là nguồn dữ liệu chính thức duy nhất cho nội dung video của lesson. `lessons.content_url` **không được dùng** cho `lesson.type = 'video'`.

**D2 — Vị trí trả progress:** Tiến độ xem (`percent`, `completed`, `lastPosition`) của student hiện tại được nhúng trực tiếp vào response của `GET /api/v1/courses/{courseId}` (trong `findCourseWithContent()`). **Không tạo endpoint `GET` riêng** cho progress.

## 3. Lý do

- **D1:** `video_assets` đã được thiết kế từ Sprint 1 đúng cho mục đích này — tách biệt metadata video (storage, duration, status xử lý) khỏi bảng `lessons`, tránh các cột luôn NULL khi `lesson.type != 'video'` (đã giải thích trong ERD Sprint 1, mục chuẩn hóa 3NF). Dùng `lessons.content_url` song song sẽ tạo 2 nguồn sự thật (data duplication), dễ lệch dữ liệu.
- **D2:** Student luôn cần xem course detail trước khi xem video (qua enroll). Nhúng progress vào cùng 1 response giảm số lượt gọi API, tránh race-condition giữa 2 lần gọi riêng (course detail và progress) cho cùng 1 lần render trang.

## 4. Schema hiện có — không cần migration mới

Đối chiếu với yêu cầu BE-VIDEO-01, BE-VIDEO-02, BE-PROGRESS-01, BE-PROGRESS-02:

| Bảng | Cột liên quan | Đã có từ | Đáp ứng yêu cầu Sprint 4 |
|---|---|---|---|
| `video_assets` | `lesson_id` (UNIQUE FK), `storage_url`, `duration`, `status` (`processing`\|`ready`\|`failed`) | `001_init_schema.sql` | ✅ Đủ cho upsert `ON CONFLICT (lesson_id) DO UPDATE`, đủ cho chuyển trạng thái `processing → ready` |
| `lesson_progress` | `student_id`, `lesson_id`, `percent`, `completed`, `last_position`, `updated_at`, UNIQUE(`student_id`,`lesson_id`) | `001_init_schema.sql` | ✅ Đủ cho upsert tiến độ, ràng buộc UNIQUE đảm bảo mỗi student chỉ có 1 bản ghi tiến độ hiện hành cho mỗi lesson (đúng yêu cầu SRS 8.2 đã ghi từ Sprint 1) |
| `watch_sessions` | — | `001_init_schema.sql` | Không dùng ở Sprint 4 (Linh chốt log-only, chưa ghi DB) — bảng vẫn giữ nguyên, không xóa, dự phòng Sprint sau |

## 5. Hệ quả

- Backend (`findCourseWithContent()`) phải JOIN `video_assets` theo `lesson_id` để lấy `video.url`/`video.duration`, JOIN `lesson_progress` theo `(student_id, lesson_id)` để lấy `progress`.
- Nếu `video_assets.status != 'ready'`, API trả `video: null, videoStatus: "processing"` — không trả `storage_url` khi chưa sẵn sàng (tránh client phát video chưa xử lý xong).
- Progress chỉ trả cho student đã enroll — Admin/Instructor không nhận field `progress` (đã ghi trong Sprint4_plan.md mục BE-PROGRESS-02).
- Logic "percent không giảm, completed sticky" nằm ở **tầng service** (BE-PROGRESS-01), không phải ràng buộc DB — DB chỉ lưu giá trị cuối cùng sau khi service đã tính toán đúng.

## 6. Việc còn lại (Tú, mục 2.1 — chờ OpenAPI)

Sau khi Quân cập nhật `docs/openapi-spec.yaml`, verify lại:
- Field name trong response JSON (`video.url`, `video.duration`, `progress.percent`, `progress.completed`, `progress.lastPosition`) có khớp đúng camelCase với tên cột snake_case tương ứng không (ai map, map ở đâu — giống vấn đề naming convention đã thống nhất từ Sprint 1).
- `videoStatus` field (khi video chưa ready) có được định nghĩa rõ trong OpenAPI schema không, tránh FE (An) không biết xử lý trạng thái này.
