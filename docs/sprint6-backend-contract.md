# Contract Backend Sprint 6 — Quân, 29/10/2026

Baseline main: `1fadaa9cd446b41acee59742d223c5aaf0d03db6`. Nhánh local: `feature/BE-SNAPSHOT-01-analytics-foundation`.

## Trạng thái quyết định

PR [#138](https://github.com/edutrack-lms/edutrack-lms/pull/138) ở head `61dcdfd` chưa merge. Tài liệu này ghi **contract Backend được Quân xác nhận ngày 29/10**, cùng thiết kế/code local để review; chưa coi chúng đã có trên main/Neon. Không thay thế ba bộ expected của Linh hoặc nghiệm thu QA của Tài.

Quân chốt bổ sung Watch Time tối thiểu trong Sprint 6; snapshot current-state bất biến theo ngày Việt Nam, kích hoạt bằng lệnh vận hành trước; Audit thành công cùng transaction cho xóa course và đổi trạng thái publish. Completion Rate theo tiến độ hiện tại của mọi bài bắt buộc; hai biểu đồ module/phổ điểm chỉ làm khung chờ đặc tả. At-risk, Drop-off API/UI, scheduler triển khai thực tế và load 1.000 users không thuộc phần code này. Sprint 5 giữ trạng thái đã đóng.

## Nguồn metrics dùng chung

`analytics-source.service.js` nhận pool hoặc transaction client được inject, không tự tạo pool. Một SQL statement đọc toàn bộ nguồn headline metrics từ một PostgreSQL read view; `items` vẫn phân trang riêng và không làm mẫu số cho cả lớp. Service này là nội bộ; HTTP phải xác thực owner instructor/admin trước khi đọc/trả dữ liệu.

| Field | Nguồn/công thức | Không có dữ liệu |
| --- | --- | --- |
| totalStudents | COUNT enrollment active/completed của course | 0 |
| submittedStudentQuizPairs | Cặp student–quiz có submitted thuộc course, student trong tập trên | 0 |
| averageScore | Trung bình best stored score từng cặp đã nộp, làm tròn 2 chữ số | null nếu không có cặp |
| passRate | Cặp có ít nhất một submitted attempt đạt điểm thô / cặp đã nộp, % làm tròn 2 chữ số | null nếu không có cặp |
| completionRate | Học viên đã hoàn thành tất cả bài required hiện tại / totalStudents, % làm tròn 2 chữ số | null nếu không có học viên; 0 nếu có học viên nhưng không có bài required |
| totalWatchTime | SUM maximum counter hợp lệ từng phiên được tracking, của học viên active/completed và video thuộc course | null nếu chưa có phiên có counter; 0 nếu có counter bằng 0 |

Pass dùng `awarded_points * 100 >= total_points * 60`, không dùng score đã làm tròn. 59.995 hiển thị 60 vẫn trượt. In-progress và dropped/unenrolled không vào mẫu số điểm. Completion dùng `lesson_progress.completed` sticky; enrollment.completed chỉ là trạng thái lịch sử, không đủ chứng minh đã xong nội dung required hiện tại. Optional không tính. My Courses vẫn dùng latest result.

Watch Time là **thời gian xem đã ghi nhận từ các phiên có instrumentation**, không khôi phục hoạt động cũ. Legacy session có counter null được giữ nguyên và không suy từ started_at/ended_at/max_position/lastPosition. Khi trộn phiên cũ và mới, SUM chỉ bao gồm counter đã biết; UI nên ghi “Thời gian xem đã ghi nhận” để không ngụ ý đầy đủ lịch sử. Không cộng heartbeat trong cùng session; 10→20→30→20→30 = 30. Hai session 30 và 10 = 40.

`GET /api/v1/courses/{courseId}/analytics` giữ các field/quyền/phân trang cũ, bổ sung completionRate/totalWatchTime theo [OpenAPI](openapi-spec.yaml). Chưa thêm module series, histogram, đọc snapshot qua HTTP hoặc endpoint chỉnh điểm/đổi quyền.

## Watch Time tối thiểu

- `POST /api/v1/lessons/{lessonId}/watch-sessions`: body `{sessionId}` UUID ổn định do client tạo. Khởi tạo một session, trả HTTP 200 cả khi retry cùng student/video. ID bị dùng cho student/video khác hoặc legacy session → 409.
- `PUT /api/v1/lessons/{lessonId}/watch-sessions/{sessionId}`: `{sessionWatchSeconds,currentTime,ended?}`. Trả `{sessionId,sessionWatchSeconds,maxPosition}`. Counter/vị trí hữu hạn, không âm, vị trí ≤ duration DB; counter ≤ 1e9 và không vượt elapsed server từ lúc start + dung sai 2s. Server cắt xuống 0.01s rồi lấy GREATEST cho counter/vị trí. Không dùng MAX này cho `lastPosition` của Progress.
- Cả hai chỉ cho student active, enrollment active/completed, course published và video ready. JWT/account là nguồn studentId; quan hệ course/lesson/asset và duration đọc từ DB. Các định danh khác trong body không có quyền thay nguồn. Student khác không thể chiếm session dù có enrollment hợp lệ.
- Player bắt đầu khi native `playing`, đo wall-clock từ lúc server xác nhận start; heartbeat 10s, flush khi pause/waiting/seeking/ended/unmount, retry cùng session và counter mới nhất khi online/heartbeat. Pause/buffering/seek không tính; playbackRate không nhân thời gian. Preview instructor không tracking. Không gọi thêm Progress từ tracker.
- Counter cập nhật độc lập với Progress: không tự completed, không đổi resume hoặc phát video_completed. Trường ended là dấu mốc best effort, không đóng băng counter: sample trễ và replay có thể tăng max sau dấu mốc này.
- Khi chưa start thành công, thời gian xem chưa được xác nhận có thể thiếu. Navigation/browser đóng có thể mất phần đuôi; chưa có durable outbox hoặc exactly-once transport. Sau unmount không tạo timer retry nền. Đây là telemetry client báo với kiểm tra biên thời gian, không phải cơ chế xác thực việc tham gia học/thi. Các giới hạn này cần nằm trong expected và lời giới thiệu KPI.

## Snapshot

`npm run analytics:capture -- <courseId> <YYYY-MM-DD>` trong backend, dùng private env vận hành đã được kiểm đúng DB/role. Không truyền URL/credential vào docs/log. Lệnh chạy độc lập theo yêu cầu vận hành; lịch chạy tự động chưa được triển khai.

Kỳ ngày có ý nghĩa ngày dân sự **Asia/Ho_Chi_Minh**, biên `[00:00 ngày D,00:00 D+1)`. Ví dụ kỳ 29/10 là `[2026-10-28T17:00:00Z,2026-10-29T17:00:00Z)`. Hai cột TIMESTAMP cũ lưu nhãn local không offset (`2026-10-29 00:00:00` → `2026-10-30 00:00:00`); không phụ thuộc timezone của PostgreSQL/Node. `created_at` là TIMESTAMPTZ thời điểm ghi thực.

Đây là current-state ở lúc chạy, **không filter activity theo period**. Ngày truyền vào là nhãn kỳ vận hành; chạy bù không tái dựng trạng thái quá khứ. Trạng thái đã frozen không thể đòi luôn bằng API live sau khi dữ liệu thay đổi. Ngày/tuần không phải hai lịch job đã hoàn thành; code hiện chỉ hỗ trợ ngày.

Service khóa course FOR SHARE để tránh xóa giữa lúc ghi, advisory transaction lock theo course/day để serialize các runner, đọc metrics bằng một statement, ghi trọn bộ sáu metric trong một transaction. Unique `(course_id,metric_type,period_start,period_end)` chống trùng. Retry/concurrent nhận lại ID/value/created_at cũ; không UPDATE. Nếu tồn tại bộ partial/khác metric của legacy → SNAPSHOT_CONFLICT, không tự sửa/xóa. Lỗi một metric rollback toàn bộ, chạy lại sau sửa lỗi được phép. Late data vào lần capture mới, không sửa kỳ cũ. Chưa có version/recompute/retention job.

FK course cascade của 001 vẫn có hiệu lực: xóa course xóa snapshot/watch data phụ thuộc. Không cam kết giữ snapshot khi course bị xóa. Snapshot runner không ghi audit thao tác người dùng, không giả mạo JWT/system actor.

## Audit

| API/hành động thành công | action | resource_type | actor |
| --- | --- | --- | --- |
| DELETE course khi không bị khóa lịch sử quiz | course.deleted | course | user được middleware xác thực |
| PATCH status draft→published | course.published | course | user được middleware xác thực |
| PATCH status published→draft | course.unpublished | course | user được middleware xác thực |

Kiểm lại owner/admin dưới khóa course trong transaction. Ghi mutation + audit trên cùng client; audit lỗi thì rollback mutation. Retry PATCH cùng trạng thái/no-op, sửa title, request bị từ chối, QUIZ_LOCKED/NOT_FOUND không tạo audit thành công. Retry DELETE đã xóa trả 404, không thêm audit. Không log raw body, token/password, connection string, request header hoặc arbitrary details. `actor_id/action/resource_type/resource_id/created_at` đủ cho phạm vi tối thiểu. resource_id của audit không FK course nên log xóa còn lại; actor FK RESTRICT giữ hành vi hiện có. Không thêm API sửa điểm/role hay policy giữ log sau xóa user.

## Migration và tích hợp với Tú

Theo xác nhận của Quân, **Tú phụ trách bản migration cuối cùng**. `006_analytics_foundation.sql` trong nhánh Backend là bản nháp phục vụ implementation/test, để Tú đối chiếu và hoàn thiện; không xem đây là bản DB đã chốt để áp dụng. Trước khi tích hợp, thống nhất số/tên migration và chỉ giữ một bản cuối. Không sửa 001–005 và chưa áp lên Neon. Các thay đổi trong bản nháp:

- Watch: thêm counter nullable và `tracking_started_at TIMESTAMPTZ` cho phiên instrumentation mới. Giữ cột thời gian cũ; start/end của phiên mới ghi UTC vào TIMESTAMP. Không tự diễn giải/chuyển timezone dữ liệu cũ.
- Snapshot: metric_value nullable và NUMERIC(20,2) đủ tổng giây lớn hơn giới hạn DECIMAL(10,2) cũ; thêm created_at TIMESTAMPTZ/default cho bản ghi mới. Legacy created_at giữ null vì không biết lúc capture; không bịa thời điểm cũ bằng lúc migration. Unique và CHECK end>start; migration chạy lại an toàn với chính schema này.
- Audit dùng bảng/cột/FK sẵn có, không thêm trường chứa payload.

Tú cần đọc schema thực tế từng branch và kiểm **trước** migration: snapshot trùng theo identity; period sai; giá trị metric ngoài precision mới; column/constraint/index cùng tên nhưng khác định nghĩa; session đã có cột từ công việc song song. Migration cố tình báo lỗi nếu có dữ liệu trùng/sai; không tự dedupe hay reset. Quyền đề xuất để kiểm: runtime SELECT/INSERT/UPDATE watch_sessions, INSERT audit_logs (không cấp UPDATE/DELETE audit), SELECT dữ liệu nguồn cho Analytics; operator snapshot SELECT nguồn/course và SELECT/INSERT analytics_snapshots, không UPDATE/DELETE snapshot. Quyền schema/extension/sequence theo loại đối tượng thực; không cấp owner/superuser cho runtime. Đây là quyền cần Tú xác minh, không phải xác nhận role Neon hiện có đã đủ.

Thứ tự rollout: review migration/contract và merge dependencies → preflight/schema/privileges trên môi trường riêng → migration → Backend → Player → chart integration. Version code này yêu cầu migration 006; không gọi Analytics mới trên schema chỉ tới 005. Test seed được đổi từ danh sách hardcode 001–005 sang đọc toàn bộ migrations, giữ nguyên assertion/AC Sprint 5.

## Phân rã công việc và AC

Mã dưới đây là task breakdown local, chưa tạo issue/assignee trên GitHub; không tự đặt ước lượng/lịch sprint khi nhóm chưa xác nhận.

| Task | Phụ thuộc | AC/đầu ra | Tình trạng local |
| --- | --- | --- | --- |
| BE-SNAPSHOT-01.1 Contract/source | Quyết định Quân | Một nguồn unpaginated, giữ best/latest và raw-pass, null/zero đúng | Đã code + OpenAPI |
| BE-SNAPSHOT-01.2 Watch API | DB-AUDIT-01 upgrade | Auth/binding/session MAX/retry/position validation; không đổi Progress | Đã code |
| BE-SNAPSHOT-01.3 Player producer phụ trợ | Watch API | Chỉ đo playing, loại pause/buffer/seek; retry cùng session; preview không ghi | Đã code, An review tích hợp |
| BE-SNAPSHOT-01.4 Capture command | Source + schema | Snapshot atomic, frozen/idempotent/concurrent, null, kỳ local, lỗi không có partial | Đã code, chưa scheduler |
| BE-SNAPSHOT-01.5 Audit API | Schema/quyền Audit | Actor xác thực; transitions/delete cùng transaction; audit lỗi rollback; giữ quiz lock | Đã code |
| BE-SNAPSHOT-01.6 Integration | Tú/Linh/An/Tài review | DB preflight/quyền, expected M5, CI đúng SHA, UI đối chiếu capture đúng lúc | Chưa nghiệm thu |

Linh sở hữu metrics spec và ba bộ expected chính thức; Backend fixtures mới chỉ là kiểm thử kỹ thuật độc lập. Tài bổ sung matrix API/DB/snapshot/UI và browser thật cho tracking; An sở hữu khung biểu đồ/loading/empty/error. Tú phụ trách bản cuối của DB-AUDIT-01, gồm migration/schema/index/quyền/fixture; Quân cung cấp bản nháp và yêu cầu từ Backend, rồi đồng bộ code/test theo bản Tú chốt để tránh hai migration trùng số.

## Kiểm thử và giới hạn

- Backend mới: cold start/null; in-progress; 103 học viên và nhiều cặp quiz phân trang; raw 59.995/60; dropped/unenrolled; completion hiện tại; Watch ownership/retry/out-of-order/MAX/session sum/validation; frozen concurrent snapshot; batch rollback; Audit transitions/delete/rollback và bảo toàn QUIZ_LOCKED.
- Frontend mới chạy code tracker thật và VideoPlayer với React effects/StrictMode: wall-clock ở playbackRate khác, pause/buffer/seek, retry cumulative, 403 dừng, preview không gửi.
- Regression Backend áp toàn bộ migrations trên DB PostgreSQL local riêng. Frontend test/build/lint theo scripts repo. Không bật CI=true để ép test vào Neon; override mọi URL test bằng DB riêng trước khi đọc private env. Không chạy SQL/test ghi vào Neon chung trong phiên này.
- Chưa claim p95/load, browser video thật/CDN, CI của nhánh mới, quyền/schema thực tế Neon, lịch job deployed hoặc ba bộ dữ liệu M5 đã nghiệm thu. Các phần Sprint 5 đã được Quân chấp nhận không bị mở lại.
