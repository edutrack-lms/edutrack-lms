# Sprint 5 — Role backend, ma trận quyền và trạng thái bàn giao

Ngày cập nhật: **21/10/2026 (giờ Việt Nam)**. Owner phần DB: **Tú**.
Theo dõi tại [#116](https://github.com/edutrack-lms/edutrack-lms/issues/116),
[PR #124](https://github.com/edutrack-lms/edutrack-lms/pull/124) và
[PR #125](https://github.com/edutrack-lms/edutrack-lms/pull/125).

**Bổ sung 22/10/2026:** An đã báo backend dùng `edutrack_backend_an` trên Neon,
health/login và UI đạt trong phạm vi các ca mô tả. Xem
[bản tiếp nhận An](SPRINT5_AN_ACCEPTANCE_INTAKE_20261022.md). Gói evidence đã
review (18 JSON/23 PNG, checksum 41/41); xem
[kết quả](SPRINT5_AN_EVIDENCE_REVIEW_20261022.md). Ma trận quyền đầy đủ chưa có
trong gói; Tài chưa có báo cáo. Các mục bên dưới
là trạng thái tại bản bàn giao 21/10, không ghi đè evidence lịch sử.

**Role đã được tạo theo kết quả SQL Neon do Tú cung cấp; việc backend trên máy
An/Tài thực sự sử dụng role mới vẫn chờ xác minh.** Không coi cấp quyền, gửi URL
hoặc CI xanh là bằng chứng hoàn tất chuyển role hay nghiệm thu UI/Player.

## 1. Các mốc và bằng chứng

| Phạm vi | Mốc và nguồn |
| --- | --- |
| Ứng dụng trong evidence #124 | `81ea926ae84fdf2a06b1d6c74901c84cc5b81415` |
| Mã seed | `f8f4b24683ca4dd489871bb94fc1e1bddd4007e9` |
| Head evidence #124 | `b4c0369e31b3fee2847b2cee5815b0c4d3e655f1` |
| Head cấu hình #125 | `bae1560667f6001d898e219c8d8ebfd56fccdce4` |
| Head tài liệu bàn giao #126 | `71e140211d568a7b845451e8132deadd8d6385fc` |
| Role runtime | `edutrack_backend_an` |
| Môi trường tích hợp | Neon PostgreSQL 17, project `floral-sea-81928463`, branch `production`, DB `edutrack_integration` |
| Tạo role trên Neon | Tú thực hiện trong SQL Editor; ảnh kết quả có DO, COMMIT, can_login=true và các cờ quản trị=false |
| URL/tài khoản demo | Tú xác nhận đã gửi lại URL hoàn chỉnh cùng tài khoản demo riêng cho An/Tài; chưa có kết quả kết nối từ hai máy |

Role owner tiếp tục dành cho quản trị/migration. Các lượt smoke của Quân trong
#124/#125 là evidence lịch sử với cấu hình/role được ghi trong từng biên bản;
không sửa chúng để mô tả như đã chạy bằng role runtime mới.

## 2. Ma trận quyền cho backend hiện tại

| Đối tượng | Quyền runtime | Ghi chú |
| --- | --- | --- |
| Database `edutrack_integration` | CONNECT | Dùng URL role runtime khi chạy backend |
| Schema `public` | USAGE | Không cấp CREATE |
| 13 bảng bên dưới | SELECT, INSERT, UPDATE, DELETE | Đủ các thao tác ứng dụng hiện có; vẫn cần smoke bằng role mới |
| Sequence | Chưa cần theo migrations 001–005 | IDs dùng UUID/gen_random_uuid(); không có SERIAL/IDENTITY/sequence trong migrations đã review |
| Database/schema/table ownership | Không cấp | Owner giữ cho quản trị/migration |
| SUPERUSER, CREATEDB, CREATEROLE, REPLICATION, BYPASSRLS | Không cấp | SQL provisioning khai báo các cờ NO tương ứng |
| TRUNCATE, CREATE/ALTER/DROP ứng dụng, quyền tương lai mặc định | Không cấp | Rà lại theo nhu cầu khi schema/chức năng thay đổi |

13 bảng: `users`, `courses`, `modules`, `lessons`, `video_assets`,
`enrollments`, `quizzes`, `questions`, `options`, `submissions`, `answers`,
`answer_options`, `lesson_progress`.

Đây là role cho backend dùng chung. Giới hạn dữ liệu theo student/instructor do
API kiểm soát; quyền DML của role không tự cách ly dữ liệu của từng người kiểm
thử. Dùng course/student riêng có nhãn người phụ trách để bảo toàn baseline.

Nếu thêm sequence hay chức năng ghi bảng khác ở sprint sau, Tú đối chiếu schema
thực tế và cấp quyền cần thiết; không suy từ ma trận hiện tại để cấp toàn bộ
quyền trên mọi bảng/sequence tương lai.

## 3. Kiểm tra thực sự chạy bằng role runtime

An/Tài dùng [hướng dẫn backend/frontend hiện tại](neon-local-setup.md).
Nguồn cấu hình ban đầu là PR #125 tại `bae1560`; các bổ sung sau merge phải ghi
theo SHA backend/frontend thực tế trong evidence.
Mỗi người chạy backend/frontend trên máy mình. `backend/.env` chứa URL runtime
đầy đủ giữ tham số TLS; `DATABASE_TRANSPORT=auto`. Mật khẩu DB, mật khẩu demo
và JWT signing secrets được quản lý riêng, không đưa vào evidence công khai.

Chạy các truy vấn sau qua **cùng cấu hình kết nối mà backend dùng**. Kết quả SQL
Editor kết nối bằng owner không chứng minh backend đã chuyển role.

```sql
SELECT current_database() AS database, current_user AS role;

SELECT rolcanlogin, rolsuper, rolcreatedb, rolcreaterole,
       rolreplication, rolbypassrls,
       has_schema_privilege(current_user, 'public', 'USAGE') AS schema_usage,
       has_schema_privilege(current_user, 'public', 'CREATE') AS schema_create
FROM pg_roles WHERE rolname = current_user;

SELECT table_name,
       has_table_privilege(current_user, 'public.' || table_name, 'SELECT') AS can_select,
       has_table_privilege(current_user, 'public.' || table_name, 'INSERT') AS can_insert,
       has_table_privilege(current_user, 'public.' || table_name, 'UPDATE') AS can_update,
       has_table_privilege(current_user, 'public.' || table_name, 'DELETE') AS can_delete
FROM (VALUES ('users'), ('courses'), ('modules'), ('lessons'), ('video_assets'),
             ('enrollments'), ('quizzes'), ('questions'), ('options'),
             ('submissions'), ('answers'), ('answer_options'), ('lesson_progress')) AS t(table_name);
```

Mong đợi: database=`edutrack_integration`, role=`edutrack_backend_an`, login và
schema_usage=true, các cờ quản trị và schema_create=false, đủ bốn quyền trên
13 bảng. `npm run db:check` in database/role/version từ cùng pool backend,
trong đó `role` lấy từ `current_user`. Đây là bước xác nhận danh tính kết nối;
các truy vấn quyền phía trên và smoke API vẫn cần thực hiện riêng.

## 4. Checklist xác minh ứng dụng và baseline

| Kiểm tra trên máy An/Tài | Trạng thái tại thời điểm bản ghi |
| --- | --- |
| Xác nhận nhận đủ URL và tài khoản demo | Chờ hai người xác nhận; Tú đã xác nhận gửi |
| Danh tính kết nối và ma trận quyền ở mục 3 | Chờ kết quả qua kết nối runtime |
| `db:check`, `/health`, đăng nhập student/instructor | Chờ kết quả bằng role mới |
| Đọc Course Detail, My Courses, Instructor Analytics của baseline | Chờ đối chiếu trước/sau; chỉ đọc |
| Tạo/enroll course/student/module/lesson/quiz riêng | Chờ kiểm tra thao tác ghi qua API; ghi IDs |
| Quiz Start/Submit/Result/History và latest/best score | Chờ evidence riêng; không nộp bài trên baseline |
| Player phát/tua, lưu/khôi phục vị trí, 90%, sticky, pause, mất mạng/retry | An/Tài xác minh trên fixture riêng, ghi phần chạy/chưa chạy |
| Restart/idle/reconnect và bảo toàn transaction | Tài xác minh riêng theo phân công #125 |

Baseline cần giữ: course `1ad2af83-de44-5cd8-a5f0-63ec34066177`, 5 học viên,
3 cặp student/quiz đã nộp, averageScore 83,33, passRate 66,67%, progress theo
new/active/failed/passed/sticky là 0/0/50/100/100; sticky latest score=0 và vẫn
completed. Đây là mốc tham chiếu #124, không phải phép đo live mới.

Giữ riêng course Isolated submit `578a4af8-42f5-4ffb-93f1-2d6c13fe88ec` và
quiz Editor `a385ae6a-38d3-487f-8fb6-eccafa2eb51b` của lượt #124; fixture cấu
hình #125 dùng course `795e5d8c-02de-47cd-b6d5-8276a000c93f`. Không dùng các
fixture evidence này làm dữ liệu reset cho suite tự động. Các ID còn lại và
trạng thái được ghi tại [bàn giao #126](https://github.com/edutrack-lms/edutrack-lms/blob/71e140211d568a7b845451e8132deadd8d6385fc/docs/SPRINT5_NEON_DATA_HANDOFF.md).

Khi gửi kết quả: SHA backend/frontend thực tế, seed SHA, DB/PostgreSQL, người
chạy và thời gian, fixture IDs, bước thao tác, expected/actual, HTTP status và
requestId khi có lỗi, link evidence đã loại secrets. Không chạy suite/reset
fixture tự động trên Neon chung. **#116 tiếp tục mở**.

## 5. Review đã thực hiện trong Codex

- #124 tại `b4c0369`: 38/38 file khớp kích thước/SHA-256; đã mở đủ 14 ảnh,
  đọc 7 JSON và 17 Markdown/DOM snapshot. Không thấy thông tin đăng nhập trong
  nội dung đã kiểm tra. Summary 35+8=43 và trạng thái baseline/fixture khớp
  biên bản. Đây là review gói evidence, không phải chạy lại HTTP hoặc UI live.
- #125 tại `bae1560`: đã review code/config/docs và lockfile. 6/6 test hiện có
  trong `database-config.test.js` và `db.pool.test.js` đạt, 0 fail/skip trên
  Node 24.19.0 local. Bốn tình huống kiểm tra riêng xác nhận backend/.env nạp
  cố định ở cả cwd root/backend, shell được ưu tiên, root .env và .env.local
  không ghi đè. Không dùng credentials thật trong các kiểm tra cấu hình.
- Kiểm tra quyền role và 9 bước HTTP tạo fixture qua backend tại cùng mã #125
  đã đạt trên PostgreSQL 14.24 local/DB riêng. Kết quả local không thay thế
  smoke role mới trên Neon. Các report được lưu cùng tài liệu này.
- Không phát hiện lỗi chặn trong phạm vi code/config/evidence đã review.
  `postgresBackend.ssl=false` không phải trạng thái TLS của socket WSS;
  driver dùng secure WebSocket và không chuyển transaction sang HTTP fetch.
- README #125 tham chiếu tài liệu tích hợp của #124; giữ phụ thuộc merge hai
  PR như kế hoạch Quân nêu. CI trong email là bằng chứng theo SHA của Quân;
  lượt review này không xác minh lại CI từ GitHub API.

Report của lượt kiểm tra: [tổng hợp review](evidence/sprint5-tu-runtime-review-20261021/review.json),
[6 test cấu hình/pool](evidence/sprint5-tu-runtime-review-20261021/local-config-tests.txt),
[quyền role local](evidence/sprint5-tu-runtime-review-20261021/local-role-permissions.json),
[9 bước HTTP local](evidence/sprint5-tu-runtime-review-20261021/local-backend-http.json).

Nhận xét cho #124/#125 và cập nhật #116 được soạn ở
[bản nội dung review](SPRINT5_NEON_REVIEW_COMMENTS.md).
Việc đăng review/comment GitHub chưa được xác nhận: proxy hiện từ chối
`api.github.com`. Không ghi nhận là đã approve, đăng issue hoặc merge chỉ vì
đã lưu tài liệu này.
