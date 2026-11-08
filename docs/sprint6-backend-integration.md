# Bàn giao Backend tích hợp Sprint 6 — 01/11/2026

> **Cập nhật 08/11/2026:** #139 đã merge tại main `1b1dcae`. CI cuối của implementation đạt 255 Backend / 54 Frontend / 115 regression / 6 official browser cases. [Kết luận nghiệm thu](sprint6-review.md) và [bàn giao rollout #50](sprint6-rollout-handoff.md) thay các mục chờ tích hợp/review/expected trong checkpoint 01/11 bên dưới. Giữ nguyên nguồn và số liệu lịch sử; không nhận thành đã áp lên Neon.

Refs #139, #138, #142, #141, #143, #40, #42, #13.

## Phiên bản và phạm vi đã hoàn tất

Nhánh `feature/BE-SNAPSHOT-01-analytics-foundation` của PR #139 đã nhận main `ce7c895ce19372972ec788378278a04435bf41bb`, gồm backlog #138, DB #142, Frontend chính #143 và matrix #141. Commit gộp là `0dd769b`; dùng `git rev-parse HEAD` để ghi chính xác head bàn giao và đối chiếu với head/CI của PR. #144 đã đóng, không phải nhánh Frontend để tích hợp.

Chỉ có một migration `006_analytics_foundation.sql`, giữ nguyên bản cuối của Tú trong #142; SHA-256 `9028e7d13692c3dff1cf7f5b21e2f85169fbb8d3855254a7e566ba69f1cf1bf4`. Không đổi 001–005. `backend/package.json` giữ đủ `analytics:capture`, `db:preflight`, `db:fixture:s6`.

API Analytics và Snapshot dùng chung nguồn metrics; API trả `completionRate` theo %, `totalWatchTime` theo giây, giữ phân biệt `null` và 0. Headline độc lập phân trang và bộ lọc tên trong trang. Watch Time đến từ counter của phiên tracking, không suy từ Progress hoặc vị trí tua. OpenAPI đã đối chiếu với route, DTO và validation đang chạy; không phát sinh API/field mới trong lần tích hợp này. Chi tiết nằm trong [contract](sprint6-backend-contract.md) và [OpenAPI](openapi-spec.yaml).

Snapshot chụp current-state khi chạy, sáu metrics ghi trong một transaction, frozen ở lần thành công đầu tiên. Nhãn ngày Việt Nam có biên [start,end); ngày chạy bù không tái dựng lịch sử. Audit chỉ ghi thành công `course.deleted`, `course.published`, `course.unpublished` cùng transaction với mutation và actor xác thực.

## Policy operator đã chốt

Quân chốt ngày 01/11/2026: giữ `FOR SHARE`, dùng operator nội bộ riêng với `UPDATE(id)` trên `courses`, SELECT nguồn và SELECT/INSERT Snapshot. `UPDATE(id)` cũng cho phép sửa ID thật của course không bị FK chặn; đây là quyền ghi đã được chấp nhận cho operator tin cậy. Không cấp UPDATE toàn bảng/cột course khác hoặc UPDATE/DELETE/TRUNCATE Snapshot. Connection operator chỉ dùng lệnh vận hành; API dùng connection runtime riêng, không đưa connection DB vào browser.

Template [grant-sprint6-access.sql](../scripts/sql/grant-sprint6-access.sql) vẫn cần owner kiểm đúng target/schema/role/effective grants trước khi áp. Quyết định policy và test local không có nghĩa đã áp migration/grants lên Neon. Kiểm độc lập của Tú về PUBLIC, membership, SET ROLE/NOINHERIT và quyền thực thi vẫn là bước bàn giao.

## Chạy trên DB test riêng

### 1. Nhận đúng code và môi trường

Sau khi bảo toàn thay đổi riêng, checkout nhánh Backend, fetch/pull theo quy trình nhóm rồi ghi SHA:

```bash
git switch feature/BE-SNAPSHOT-01-analytics-foundation
git pull --ff-only origin feature/BE-SNAPSHOT-01-analytics-foundation
git rev-parse HEAD
npm --prefix backend ci
npm --prefix frontend ci
```

Dùng Node 22/PostgreSQL 14 để khớp CI. Mỗi người dùng DB local/test riêng đã xác nhận, không chạy fixture hoặc auto test ghi dữ liệu trên Neon chung. Không dùng owner/superuser làm bằng chứng role hạn chế.

Chuẩn bị private environment ngoài repository, mode 0600. Tách file owner/runtime/operator; nạp đúng file trong từng terminal trước khi chạy, không bật shell tracing. Shell environment có ưu tiên hơn `backend/.env`.

| Terminal | Biến cần có | Mục đích |
| --- | --- | --- |
| Owner test | `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`; `DATABASE_URL`; `DATABASE_TRANSPORT=tcp`; `PGOPTIONS` pin search_path | psql và Node phải trỏ cùng DB/schema test đã kiểm tra |
| API runtime | `DATABASE_URL` của runtime; `DATABASE_TRANSPORT=tcp`; `PGOPTIONS`; `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`; `PORT=3000` | Chạy API bằng role ứng dụng, secret test riêng |
| Capture operator | `DATABASE_URL` của operator; `DATABASE_TRANSPORT=tcp`; `PGOPTIONS` | Chạy capture riêng với policy trên |

Không ghi giá trị URL/password/token vào tài liệu, command history hoặc evidence. `PGOPTIONS` cần giữ schema ứng dụng đã thống nhất ở đầu search_path. Ví dụ cách nạp file private đã tự chuẩn bị:

```bash
set -a
source /DUONG_DAN_RIENG/edutrack-test-owner.env
set +a
```

### 2. Preflight, migration và quyền

Với DB test trống, trong terminal owner ở repository root, tạo schema nền trước:

```bash
for migration in migrations/00[1-5]_*.sql; do
  psql -X -v ON_ERROR_STOP=1 -f "$migration" || exit 1
done
npm --prefix backend run db:preflight
psql -X -v ON_ERROR_STOP=1 -f migrations/006_analytics_foundation.sql
```

Vòng lặp trên chỉ dành cho DB test mới; dừng khi bất kỳ migration lỗi, xử lý nguyên nhân trước khi tiếp tục. Chỉ áp 006 khi preflight đạt. Với DB đã tồn tại, owner kiểm lịch sử/schema và chỉ áp migration còn thiếu bằng quy trình nhóm; không chạy lại toàn bộ DDL cũ để giả lập nâng cấp. Không tự dedupe/backfill khi preflight từ chối.

Owner tạo role test riêng theo policy nhóm, kiểm quyền nghiệp vụ runtime hiện có, rồi review và áp template bổ sung Sprint 6:

```bash
psql -X -v ON_ERROR_STOP=1 -v target_schema=public \
  -v runtime_role=ROLE_RUNTIME_TEST -v snapshot_role=ROLE_OPERATOR_TEST \
  -f scripts/sql/grant-sprint6-access.sql
npm --prefix backend run db:preflight -- \
  --runtime-role ROLE_RUNTIME_TEST --snapshot-role ROLE_OPERATOR_TEST
```

Thay tên schema/role bằng target riêng đã xác nhận. Template chỉ bổ sung quyền Sprint 6, không tạo role hoặc toàn bộ quyền nghiệp vụ của API. Cần `status: PASS` và `permissionsChecked: true`; nếu chỉ kiểm schema thì chưa đủ kết luận quyền. Hướng dẫn DB chi tiết: [runbook](sprint6-db-audit-runbook.md).

### 3. Fixture kỹ thuật và chạy API/UI

Terminal owner, chỉ trên DB test riêng:

```bash
npm --prefix backend run db:fixture:s6 -- \
  --tag S6-INTEGRATION-20261101 \
  --credentials-file /DUONG_DAN_RIENG/s6-integration-credentials.json
```

Đường dẫn credentials phải ngoài repository và chưa tồn tại. Stdout chỉ có safe report; giữ credentials ở kênh riêng. Ghi course IDs từ report để đối chiếu. Dùng tag mới khi cần trạng thái đầu mới; chạy lại cùng tag không reset activity/passwords. Ba technical fixtures không thay expected nghiệp vụ chính thức của Linh #42; counter seed không phải bằng chứng video tracking thật.

Trong terminal đã nạp **runtime** environment:

```bash
npm --prefix backend start
```

Kiểm `GET http://localhost:3000/health`. Terminal Frontend dùng API runtime này:

```bash
VITE_API_URL=http://localhost:3000/api/v1 npm --prefix frontend run dev -- --host localhost --port 5173
```

Đăng nhập bằng tài khoản fixture riêng. An kiểm Dashboard với `GET /api/v1/courses/{courseId}/analytics`, null/0, đơn vị, đổi course, trang và bộ lọc tên. Student phát video để kiểm `POST /api/v1/lessons/{lessonId}/watch-sessions` và `PUT /api/v1/lessons/{lessonId}/watch-sessions/{sessionId}`; actor lấy từ JWT. Không đưa JWT vào ảnh/log chia sẻ. API chưa có endpoint đọc Snapshot; đối chiếu Snapshot bằng query chỉ đọc trong DB test.

### 4. Capture và đối chiếu

Trong terminal đã nạp **operator** environment:

```bash
npm --prefix backend run analytics:capture -- UUID_KHOA_HOC 2026-11-01
```

Thay UUID bằng course ID trong safe report. Kết quả đầu `created: true`, chạy lại cùng course/ngày `created: false`, giữ nguyên ID/value/created_at. Ba lệnh đồng thời cũng chỉ có một batch sáu metrics. Nếu course bị xóa trước khi capture khóa được, trả `NOT_FOUND`; nếu capture giữ khóa trước, xóa chờ commit rồi cascade Snapshot, Audit xóa vẫn còn. Bộ partial legacy trả `SNAPSHOT_CONFLICT`, không tự sửa.

Đối chiếu API/DB/capture tại cùng trạng thái dữ liệu trước khi tạo activity mới. Sau khi ghi activity, API live được thay đổi, Snapshot kỳ cũ vẫn frozen; không yêu cầu chúng luôn bằng nhau. Chưa có scheduler, API đọc Snapshot hoặc rollout Neon trong bàn giao này.

## Kiểm chứng trên bản tích hợp

Lượt local 01/11/2026 dùng Node 22.23.4/PostgreSQL 14-alpine với SCRAM trên container DB riêng, chỉ bind loopback. Trước import cấu hình đã override toàn bộ `DATABASE_URL`, `ANALYTICS_TEST_DATABASE_URL`, `QUIZ_TEST_DATABASE_URL`, `PROGRESS_TEST_DATABASE_URL`, `VIDEO_TEST_DATABASE_URL`, `TEST_DATABASE_URL` vào DB riêng; không bật CI để dùng nhầm Neon.

| Kiểm tra | Kết quả |
| --- | --- |
| Backend coverage | 245/245, 0 fail/skip; lines/statements 93,75%, branches 90,49%, functions 97,24% |
| Operator/capture–delete mới | 3/3, đã nằm trong tổng Backend; operator LOGIN hạn chế, không dùng owner cho capture |
| Frontend test + production build | 54/54, 0 fail/skip; TypeScript/Vite build thành công |
| Lint | 0 lỗi, 10 cảnh báo hiện có |

Build vẫn báo bundle lớn hơn ngưỡng Vite. Ba ca mới kiểm frozen/retry/concurrent và cả hai thứ tự capture–delete bằng khóa PostgreSQL thật (`pg_blocking_pids`), đồng thời chứng minh UPDATE(id) là quyền ghi thật nhưng không UPDATE title hoặc sửa/xóa/truncate Snapshot. Regression giữ các AC Sprint 5 đã chấp nhận. Không có thay đổi dependency/lockfile trong lần tích hợp.

Kết quả local không thay CI của head mới. Lấy link run gắn đúng head từ PR #139; nếu CI checkout merge ref, ghi riêng SHA checkout thực. Không dùng run f09ac19 hoặc evidence UI 117d3a2/e82e136 để gọi head mới đã được kiểm. Chưa chạy lại video/CDN thật, load/p95 hoặc ba bộ expected chính thức trong lượt local này.

## Thứ tự phối hợp tiếp theo

1. **Quân:** cập nhật nhánh #139 và đọc CI đúng head; cung cấp SHA, link run, contract và lệnh trên. Xử lý sai lệch Backend được các bạn báo; soạn nội dung để Quân tự gửi, không tự đăng review/comment hoặc merge.
2. **Tú:** kiểm độc lập đúng head bằng runtime/operator thật trên DB test riêng; đối chiếu schema 006, preflight, quyền theo cột/PUBLIC/membership/NOINHERIT, capture/retry/concurrent và capture–delete. Ghi rõ operator có UPDATE(id) thật. #40 giữ mở khi phần quyền/rollout còn pending.
3. **An và Tài:** kiểm UI/DTO trên head Backend mới; giữ #143 là Frontend chính. Kiểm video tracking thực: playing, pause/buffer/seek, retry, đổi bài; đối chiếu request/DB, không chỉ counter seed hoặc ảnh Dashboard. Ghi selector, SHA và thời điểm bằng chứng.
4. **Linh:** bàn giao đặc tả và ba bộ expected chính thức #42. **Tài** cập nhật matrix và đối chiếu API/DB/Snapshot/UI cùng trạng thái dữ liệu; Quân sửa lỗi Backend nếu phát hiện.
5. **Peer review:** nhờ thành viên khác review/Approve #139 theo CONTRIBUTING sau khi CI và các finding bắt buộc đã xử lý. PR vẫn Draft trong bàn giao này. Merge, rollout DB chung và đóng issue là các bước riêng do Quân/nhóm quyết định.

Phần tích hợp code/policy và test local của Quân đã thực hiện; kiểm độc lập, expected chính thức, video thật và rollout không được ghi hoàn tất thay người phụ trách.
