# #40 — migration Analytics, preflight và quyền vận hành

> **Kết luận 08/11/2026:** Code/schema/quyền của #40 đã nghiệm thu cùng #139 tại main `1b1dcae`. [Sprint Review](sprint6-review.md) chốt đóng #40 theo AC; rollout Neon/môi trường chung tiếp tục ở [#50](sprint6-rollout-handoff.md), phối hợp #51. Các trạng thái chờ Quân/Tài/Linh và số liệu local phía dưới là checkpoint lịch sử. Các bước preflight/apply/grants vẫn dùng cho đợt rollout, chưa được nhận là đã thực thi trên Neon.

Ngày bàn giao: 29/10/2026; cập nhật review ngày 30/10/2026. Baseline main `1fadaa9cd446b41acee59742d223c5aaf0d03db6`.
Backend phối hợp: PR #139; f09ac19 là head trước tích hợp. Cập nhật ngày 01/11/2026: Quân đã nhận main ce7c895 gồm DB #142/UI #143/matrix #141. Xác định head chạy thực tế bằng git rev-parse HEAD và bàn giao [Backend](sprint6-backend-integration.md).

## Phạm vi và thứ tự tích hợp

Migration `006_analytics_foundation.sql` này là bản nâng cấp cho ba bảng từ 001, thay bản 006 nháp trong #139. **Chỉ giữ một file 006 cuối cùng.** Không đổi 001–005. Quân đồng bộ migration và tests này trước khi tích hợp Backend. Schema mới không được suy ra từ snapshot 18/18 của 13 bảng Sprint 5.

Snapshot giữ nguyên giá trị/ID/created_at sau lần tạo thành công đầu tiên, không upsert kỳ cũ. Sáu metric và nhãn ngày Asia/Ho_Chi_Minh/local TIMESTAMP giữ contract #139; created_at là TIMESTAMPTZ. Capture là trạng thái hiện tại, không dựng lại lịch sử. Audit giữ bảng/FK cũ, chỉ dùng success action có thật theo Backend. Không mở API đọc snapshot, scheduler, histogram/module series hoặc tính năng Sprint 7.

## 1. Preflight chỉ đọc

Chạy từ backend, bằng private environment vận hành được xác nhận đúng DB/schema. Dùng DB local/test trước; chưa áp lên Neon chung nếu chưa review. Không đưa connection string lên terminal command line, PR hoặc log.

```text
npm run db:preflight
npm run db:preflight -- --runtime-role ROLE_RUNTIME --snapshot-role ROLE_OPERATOR
```

Preflight chạy BEGIN READ ONLY rồi ROLLBACK. Nó dùng chính block validation của migration, không có DDL/backfill hoặc quyền GRANT. `permissionsChecked: false` nghĩa là chưa kiểm role, kể cả status schema là PASS. Report chỉ có tên DB/schema/operator, số dòng, flags/checks và thời điểm; không dump user/password/payload.

Phát hiện schema không tương thích, index/check cùng tên nhưng sai định nghĩa, FK/deletion policy sai, duplicate snapshot, period sai, nonfinite metric/counter hoặc tracking partial thì dừng. Không tự dedupe, gán counter 0, đổi timestamp cũ hoặc xóa dòng cho migration chạy được. Owner review dữ liệu gốc rồi quyết định cách xử lý riêng.

Pin search_path vào schema ứng dụng đã xác nhận. Migration kiểm rằng ba tên bảng resolve vào đúng current_schema; không thao tác nhầm một bảng khác bị shadow trong search_path.

## 2. Áp migration và kiểm tra lại

Owner áp bằng runner/psql của nhóm với ON_ERROR_STOP=1, trên connection riêng. File tự BEGIN/COMMIT và giữ lock ba bảng trong transaction. Khi lỗi qua pg driver, phải ROLLBACK hoặc đóng đúng connection đã lỗi; không tiếp tục trên transaction aborted.

- Giữ legacy value/ID và các timestamp hiện có. created_at legacy mới thêm vẫn NULL; default clock_timestamp chỉ cho insert tương lai.
- Cho metric_value NULL; mở precision NUMERIC(20,2) cho tổng watch time.
- Counter mới NUMERIC(12,2) nullable, tracking_started_at TIMESTAMPTZ nullable. Không suy thời gian xem từ maxPosition/lastPosition/started_at.
- CHECK counter 0..1e9 thống nhất validation API #139, đồng thời chặn NaN. UNIQUE course/metric/period và CHECK end>start. FK snapshot CASCADE, actor audit RESTRICT được kiểm và giữ.
- Sau apply, chạy lại migration trong test để chứng minh idempotency, rồi chạy preflight lần nữa.

**Rollback:** failure trước COMMIT tự rollback DDL/data khi connection được rollback. Không có down migration xóa cột/dữ liệu đã phát sinh. Sau rollout thành công, nếu cần lùi phiên bản, ngừng writer mới, giữ schema mở rộng tương thích và điều tra/forward-fix; không DROP cột chứa evidence để “quay về”. Chứng minh rollback failure bằng bộ test trên DB riêng.

## 3. Quyền tối thiểu và policy Quân chốt ngày 01/11

Template owner-review: `scripts/sql/grant-sprint6-access.sql`. Đây là lệnh GRANT/REVOKE **tách riêng migration**, không tạo/đổi mật khẩu hoặc role. Dùng các psql variables target_schema/runtime_role/snapshot_role đã xác nhận; không copy metacommand psql vào Neon SQL Editor như SQL thường.

- Runtime: SELECT/INSERT/UPDATE watch_sessions; INSERT audit_logs, không UPDATE/DELETE/TRUNCATE audit. Các quyền 13 bảng nghiệp vụ có sẵn vẫn theo policy nhóm.
- Snapshot operator: SELECT các nguồn thực sự dùng, SELECT/INSERT analytics_snapshots; không UPDATE/DELETE/TRUNCATE snapshot. Không cần đọc password_hash/users cho truy vấn metrics chung.
- **Khóa course:** Quân chốt giữ SELECT FOR SHARE và snapshot operator nội bộ riêng có UPDATE(id), không UPDATE title/status/instructor_id hoặc toàn bảng. Role này cũng có thể sửa course ID thật ngoài service khi không bị FK chặn; Quân đã chấp nhận tradeoff cho operator tin cậy. Không mô tả là read-only và không dùng connection này làm API runtime/browser. Owner vẫn kiểm target/effective grants trước khi áp; policy đã chốt không đồng nghĩa Neon đã được cấp quyền.
- Owner/superuser không phải role để nghiệm thu least privilege. Checker phát hiện flags quản trị, DB/schema ownership qua quyền, grants hiệu lực và membership có thể SET ROLE vào quyền sửa protected table, kể cả NOINHERIT.
- Kiểm UPDATE toàn bảng/từng cột: runtime không được sửa Audit, snapshot operator không được sửa Snapshot. Với operator, chỉ chấp nhận UPDATE(id) trên courses, từ chối UPDATE toàn bảng/cột khác. Kiểm quyền trực tiếp, PUBLIC và role có thể SET ROLE tới, kể cả nhiều cấp/NOINHERIT. Template thể hiện policy đã chốt, **chưa phải bằng chứng áp quyền trên Neon**.
- REVOKE trực tiếp không xóa quyền qua PUBLIC/membership/ownership. Nếu preflight còn FAIL, dừng để review nguồn cấp quyền. Không REVOKE toàn schema hoặc dừng runtime An/Tài tùy tiện.
- Schema USAGE/CONNECT và UUID defaults được kiểm theo môi trường; không cấp quyền tất cả sequences khi schema không dùng sequence.

## 4. Fixture riêng, credentials riêng

Sau migration và review target, chạy ở backend trên DB test/QA riêng đã được nhóm chỉ định:

```text
npm run db:fixture:s6 -- --tag S6-DB-AUDIT-20261029 --credentials-file DUONG_DAN_NGOAI_REPOSITORY.json
```

File credentials bắt buộc nằm ngoài repository, tạo mới bằng exclusive open và mode 0600; stdout chỉ in safe report/IDs, không mật khẩu. Gửi tài khoản qua kênh riêng đã thống nhất. Không đính kèm file credentials lên issue.

Helper tạo instructor + ba student, ba course published và dữ liệu liên quan. Tag tạo namespace riêng. Rerun cùng tag giữ nguyên passwords, enrollment, attempts và progress; partial/conflicting fixture bị từ chối, không sửa đè. Khi REUSED, expected chỉ còn là mô tả trạng thái đầu, không phải lời khẳng định dữ liệu hiện hành chưa đổi.

Ba bộ này là **technical fixtures**, chưa thay ba bộ expected chính thức của Linh #42. Các counter là input tổng hợp để test DB, không phải watch time đã đo từ browser. Report ghi rõ điều đó. Video công khai 120 giây dùng lại cho fixture có khung đen; không dùng kết quả DB này để nghiệm thu nội dung hình/CDN/tracker.

| Bộ kỹ thuật | Học viên | Cặp đã nộp | Average | Pass | Completion | Watch |
| --- | --- | --- | --- | --- | --- | --- |
| Cold-start | 0 | 0 | null | null | null | null |
| In-progress | 2 | 0 | null | null | 0 | null |
| Benchmark | 3 | 4 | 87.50 | 75% | 33.33% | 40 giây |

Benchmark có A Q1 best 100 nhưng latest 0, A Q2 score 50, B hai quiz 100, C chưa nộp; có hai counter 30/10 và một legacy counter NULL. A Q2 chưa từng đạt nên lesson_progress là **0/false**, còn A Q1 giữ **100/true** dù lần nộp mới nhất bị trượt. Không dùng score 50 làm percent tiến độ Quiz. Fixture chứa answer/option/awarded points thật cho dữ liệu tổng hợp, không chỉ sửa cột score. Rerun không sửa dữ liệu fixture đã cấp; dùng tag mới trên DB test riêng để xác minh bản tạo mới.

## 5. Kiểm thử và bằng chứng

Database URL test chỉ đến PostgreSQL riêng. Dùng ANALYTICS_TEST_DATABASE_URL cho bộ DB mới, và override QUIZ_TEST_DATABASE_URL/PROGRESS_TEST_DATABASE_URL/VIDEO_TEST_DATABASE_URL/DATABASE_URL khi chạy bộ Backend kết hợp. Phải áp 001–006 lên schema public test trước; các test riêng vẫn tạo schema UUID và dọn sạch sau chạy.

```text
node --test backend/tests/analytics-db-migration.integration.test.js
npm --prefix backend run coverage
```

24 ca DB kiểm preservation của 16 bảng, preflight read-only, rerun, dữ liệu/schema sai, rollback DDL, concurrent migration, effective grants/NOINHERIT, fixture idempotency và không reset activity/passwords. Năm ca bổ sung duyệt mọi cột được bảo vệ, UPDATE courses rộng hơn id, grants trực tiếp/kế thừa/NOINHERIT/nhiều cấp/PUBLIC; chứng minh UPDATE thực thi được rồi rollback và checker phải FAIL. Fixture test đối chiếu progress Quiz với lịch sử đạt, tách score khỏi completion. Bộ Backend kết hợp #139 trước đó kiểm frozen snapshot/concurrency/atomicity, Watch MAX và audit transaction bên cạnh regression Sprint 5.

Bản Backend tích hợp bổ sung `analytics-operator.integration.test.js`: dùng operator LOGIN có mật khẩu riêng và grants hạn chế để gọi capture thật, retry/concurrent/frozen; chứng minh UPDATE(id) là quyền ghi thật và snapshot UPDATE/DELETE/TRUNCATE bị từ chối. Hai ca cạnh tranh xác nhận khóa qua pg_blocking_pids: capture thắng thì delete chờ rồi cascade/giữ audit; delete thắng thì capture NOT_FOUND và không có partial. Lượt này không thay validation độc lập của Tú trên head được bàn giao.

Lượt local ngày 30/10 cho **PR #140 độc lập**: 232/232, không fail/skip, coverage Backend 92.20%, Node 22/PostgreSQL 14 SCRAM. Xem [evidence review](evidence/sprint6-tu-db-review-20261030/README.md). 227/227 là lượt trước review; 237/237 là lượt ghép Backend #139 ngày 29/10. Không gộp các lượt hoặc gọi kết quả local mới là GitHub CI đã xanh.

Đây là validation local, không gọi là CI/GitHub Actions hoặc nghiệm thu Neon/browser. Linh còn bàn giao ba bộ expected chính thức; Quân review/đồng bộ migration và quyền; Tài đối chiếu độc lập trên SHA tích hợp. Evidence gồm mã nguồn ghép, hash file, log test, safe fixture manifest và role report, không gồm credentials.

## 6. Phạm vi AI hỗ trợ

AI hỗ trợ đối chiếu #138/#139, viết migration/preflight/template grants/fixture/test/runbook và chạy kiểm thử local. Tú đọc/review phần bàn giao bằng tài khoản của mình; không nhận số test local của Quân thành số test của Tú. Không có thay đổi trên Neon chung, không có seed/reset/snapshot lại cho Sprint 5.
