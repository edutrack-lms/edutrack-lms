# Sprint 7 — Tú: T0/T1, Refs #45 #43 #44 #50

> Cập nhật11/11/2026: đã có Backend0304f48 và lượt QA riêng mới; xem [report tiếp tục](sprint7-tu-resume-20261111.md). Các dòng D0 bên dưới giữ provenance lịch sử, không còn mô tả toàn bộ trạng thái hiện tại. Chưa nhận local technical QA thành đóng#45.

Trạng thái D0 ngày 09/11/2026 (giờ Việt Nam): đã chuẩn bị ma trận và rà schema; **chưa hoàn thành kiểm bảo mật Sprint 7**. Baseline code `1fa32e5480174afbb6274cf430481dc2e242990b`; contract/kế hoạch của Quân tại `6bc3a483f6b7004f6e7b3436ada6fe028c098bfb` trên nhánh `chore/sprint7-contract`. Hai tài liệu contract chưa có trong main baseline này. Hướng dẫn trong contract được dùng làm tiêu chí kiểm, không được tính là implementation/evidence đạt.

Sprint 6 đã nghiệm thu, #139/#148 đã merge và #13/#40 đã đóng. Rollout chung chuyển sang #50/#51. Không mở lại các phép kiểm S6 đã được nhóm chấp nhận chỉ vì đổi nhánh.

## Phạm vi API mới

Prefix `/api/v1/courses/{courseId}`:

| Route GET | Query hợp lệ |
| --- | --- |
| `/analytics/overview` | Không nhận query |
| `/analytics/videos` | `page`, `limit` |
| `/analytics/quizzes` | `page`, `limit` |
| `/risk-students` | `page`, `limit`, `riskLevel` |

Tại baseline trên chưa có bốn route/feature flag. Trạng thái probe API mới là **BLOCKED_API_NOT_IMPLEMENTED**, không phải PASS hoặc kết luận sản phẩm có lỗ hổng. Quân cung cấp revision API khi có; Tú kiểm delta tại revision đó.

## Ma trận SEC-01–08

Nguồn yêu cầu: [SRS §13](SRS_Topic_16.md) và contract Sprint 7. Cột dưới là **probe phải chạy**, không phải kết quả đã đạt.

| SEC | Route/setting và probe | Expected/evidence cần bàn giao | Trạng thái D0 |
| --- | --- | --- | --- |
| SEC-01 JWT | Cả bốn GET: guest, Bearer hỏng, hết hạn, hợp lệ; kiểm backend, không chỉ UI | Guest/expired 401; token hợp lệ chuyển sang RBAC; timestamp/token expiry được che bí mật trong report | Chờ API; cơ chế JWT cũ đã thấy trong code |
| SEC-02 RBAC | Student, owner instructor, instructor khác, admin trên từng route; lặp lại khi flag false | Student/instructor chéo khóa 403, owner/admin 200; auth/ownership chạy trước 503 flag | Chờ API |
| SEC-03 object access | Hai student/two-course fixture riêng; read progress/submission hiện có; analytics/risk không cho student dùng ID của người khác; đổi lần lượt identity/course trên cùng kết nối | Không lộ tên/score/progress người khác; cache không dùng lẫn user/course; bảo lưu request matrix và response đã che dữ liệu riêng | Chờ probe revision tích hợp; core smoke không thay probe này |
| SEC-04 instructor ownership | Bốn GET chéo khóa; PATCH/DELETE course hiện có bằng owner/khác/admin trên DB riêng | Chéo khóa 403, không mutation/audit giả; GET mới không thay DB | Chờ probe delta; không dùng owner DB cho app |
| SEC-05 password/secrets | Bcrypt và login setup; kiểm console/error/summary/log của API và load generator | Không clear password/hash/JWT/URL connection trong report; private input/output ngoài Git, mode0600; log chỉ metadata đã che | Rà static và private fixture đã thực hiện; chưa kết luận đủ SEC-05 |
| SEC-06 validation/SQL | UUID hỏng; SQL-like path/query; page 0/-1/fraction/NaN, limit 0/101, unknown/repeated/nested query; overview có query; riskLevel ngoài enum | 400 theo contract cho input sai; không SQL error/stack/secret; bind parameters, không nội suy ID/query; valid page/limit hoạt động | Chờ API; review query mới với Quân |
| SEC-07 CORS/CSRF | Origin đúng/sai, preflight với Authorization; xác nhận domain frontend khi tích hợp; kiểm auth có dùng cookie hay không | Chính sách CORS khớp domain được duyệt; nếu đổi sang cookie-session phải có CSRF; Bearer hiện tại không tự thành cookie-session | Main hardcode localhost:5173; domain triển khai chưa chốt; phối hợp An/Quân |
| SEC-08 audit | Course deleted/published/unpublished hiện có; actor JWT, cùng transaction, rollback khi audit lỗi, no-op/denied không sinh audit giả | Nguồn S6 giữ nguyên; kiểm lại phần thay đổi nếu có. Không nhận role-change/grading-policy đã có audit khi route chưa tồn tại | S6 được nhóm chấp nhận; chưa có regression/delta mới để ký PASS toàn mục |

Các kiểm tra bổ sung bắt buộc cho bốn GET: chụp invariant trước/sau trên DB test riêng để phát hiện mutation; review transaction `READ ONLY REPEATABLE READ` với một instant UTC; kiểm response không chứa answer/is_correct/SQL/secret; kiểm flag false trả `ADVANCED_ANALYTICS_DISABLED` sau auth/ownership và core vẫn hoạt động. Không dùng quyền owner để che lỗi thiếu quyền runtime.

## T0 — rà schema và query

Đã rà 001–006: không thay migration, không thêm bảng/index007. Cohort analytics active/completed, risk chỉ active; không để dropped hoặc join một-nhiều nhân số mẫu. Risk aggregate stored NUMERIC trước so ngưỡng 50; không tái sử dụng phép ép float của summary S6 làm công thức risk mới. `lesson_progress.updated_at`/`enrollments.enrolled_at`/`watch_sessions.started_at` là TIMESTAMP không timezone, diễn giải UTC theo contract; `tracking_started_at` là TIMESTAMPTZ. Không backfill clock giả.

Các điểm review khi Quân có SQL: set-based summary/module/histogram/risk; tránh N+1 từng learner; phân biệt NULL/0; best stored per submitted student/quiz; grace chính xác 7 ngày, inactive strictly >7 ngày, future clock; không lọc/page trước summary. Video position proxy không phải thời điểm thoát thật. Công thức nghiệp vụ vẫn cần expected độc lập của Linh.

Đã chạy `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` cho **SQL source S6 hiện có**, bằng runtime role, transaction read-only, UTC, fixture tổng 1.000 account/100 course/4.500 enrollment/18.000 watch/9.000 submissions. Ba course mẫu có execution time 3.566/2.500/2.249 ms; đây là ba mẫu local, **không phải P95 API hay hiệu năng Sprint 7**. Fixture đã ANALYZE, catalog có 49 index. [Raw plans, SQL và catalog](evidence/sprint7-tu-d0/s6-source-explain.json).

Script tái hiện: `S7_BACKEND_DIR=/absolute/backend node scripts/sprint7-explain.cjs /absolute/private/fixture.json`. `S7_BACKEND_DIR` chỉ cung cấp dependencies pg; SQL luôn đọc từ worktree chứa script. Private fixture do harness load tạo, ngoài Git, mode0600. Script giới hạn loopback/test DB và read-only. Không dùng script cho Neon chung.

Chưa có query mới để EXPLAIN nên **T0 chưa hoàn tất**, chưa đủ cơ sở đề xuất007. Khi có API, ghi exact product SHA/query và plan trước/sau nếu thật sự cần index; Tú sở hữu007, Quân review. Không sửa 001–006 hoặc pool chung trong nhánh này.

## Nguồn evidence và bước tiếp

- Tú S6: 245 Backend +40 role probes tại `01a3c63`, Node22.23.4/PG14.24, [evidence đã công bố](https://github.com/edutrack-lms/edutrack-lms/tree/84f9f39172d38bf346cbe110e21408d7d148080f/docs/evidence/sprint6-tu-db-review-20261102). Giữ đúng nguồn, không nhận là chạy lại tại main/Sprint7.
- Nhóm chốt S6: 255 Backend/54 Frontend/115 regression/6 Chromium tại integration main `1b1dcae`; đây là nguồn Quân/nhóm, không phải lượt Tú vừa chạy.
- D0 Tú mới chạy: xem [biên bản D0](evidence/sprint7-tu-d0/README.md); chưa có kết luận PASS SEC-01–08 hoặc Closes #45.
- Nhận product SHA API từ Quân, expected từ Linh; probe SEC, chụp evidence đúng người/commit/môi trường/expected/actual; gửi finding có bước tái hiện. Quân sửa Backend/shared CI, An phối hợp UI/CORS. Không sửa router/OpenAPI/CI chung ở nhánh review này.
- #45 chỉ đóng sau khi đủ AC và peer review. Nhánh hiện dùng Refs #45 #43 #44 #50.

## Bổ sung review thiết kế PR151 và recovery local

Ngày09/11: đã rà PR151 head `6bc3a48` theo nguồn/quyền/timestamp/kế hoạch tải; [nhận xét và hai điểm cần làm rõ](sprint7-pr151-tu-review.md). Các probe NUMERIC/UTC là kiểm semantics DB, không phải expected của Linh hoặc actual API Sprint7. Chưa gửi GitHub Approve/comment tự động.

Đã bổ sung [recovery drill giữ owner/ACL và app smoke](evidence/sprint7-tu-recovery-20261109/README.md) trên container mới; nguồn không đổi, target runtime/operator thật qua preflight và probe. Phần này phục vụ chuẩn bị #50, không đổi trạng thái #45/#46 thành PASS, không nhận là rollout Neon và không cộng12 HTTP smoke vào suite Backend245 cũ.
