# Chuẩn bị NFR-01 / #49

[Audit13operation lịch sử](../../../docs/sprint8-api-audit-20261125.md), [protocol đã chốt](../../../docs/sprint8-nfr01-plan-20261125.md). Cập nhật 01/12: implementation hai GET bổ sung ba profile `lesson_read_student`, `course_progress_self`, `course_progress_owner`; hiện có 19 profile/18 operation, ba replica = 57 report. Owner profile chọn student thực sự enrolled trong khóa của instructor; validator kiểm đúng course/subject, không chỉ status 200. Không đổi runtime/migrations/workload của #46. Đầu ra mặc định không tự kết luận NFR-01 PASS.

## Kiểm offline và preview

```sh
node tests/sprint8/nfr01/prepare-preview.cjs
node --test tests/sprint8/nfr01/controls.test.cjs
```

Controls cần quyền listen loopback; server là synthetic, không gọi DB/app. Nó giữ500response đến khi đã nhận500request, để kiểm overlap trên transport thật; đây không phải đo latency sản phẩm. Nếu process có FD limit thấp, tăng limit riêng cho tiến trình test/đo theo host policy; không đổi cấu hình hệ thống ngầm. Các attempt trước preconnect thất bại được ghi trong evidence history; không đổi thành NFR FAIL.

## Chuẩn bị một profile/replica (DB test mới)

Node22 cho generator và SUT, PostgreSQL14 loopback riêng. Tạo thư mục private0700 ngoài checkout. Config JSON0600 gồm tên trường:

```json
{
  "databaseUrl": "<private PostgreSQL loopback URI, DB name contains test or qa>",
  "schema": "s7_tu_nfr01_catalog_r1",
  "password": "<random synthetic password 16..72 bytes>",
  "profile": "catalog",
  "replica": 1
}
```

Không đưa config thật vào Git/nhóm. Dùng tên schema mới cho mỗi profile/replica; fixture output cũng phải mới. Ví dụ lệnh với đường dẫn private:

```sh
node tests/sprint8/nfr01/prepare.cjs /private/tmp/nfr01-catalog-r1/config.json /private/tmp/nfr01-catalog-r1/fixture.json
node tests/sprint8/nfr01/start-local.cjs /private/tmp/nfr01-catalog-r1/fixture.json /private/tmp/nfr01-catalog-r1/sut.json /private/tmp/nfr01-catalog-r1/pool.jsonl
```

`prepare` reuse create-new-only loader rồi thêm dataset benchmark, verify counts/ANALYZE. Nếu augment lỗi, giữ schema mới để kiểm; không dùng output lỗi làm baseline hoặc reset schema cũ. `baselineClean=null`: review declared/default fields, role/index/reset/source evidence trước nghiệm thu. `start-local` ghi version/pool/settings/source/PID và thu process/pool samples; default console logging sản phẩm được giữ.

## Chạy đo khi đã có qualification

Từ terminal khác, ở cùng source/harness đã freeze:

```sh
node tests/sprint8/nfr01/run.cjs /private/tmp/nfr01-catalog-r1/fixture.json /private/tmp/nfr01-catalog-r1/sut.json /private/tmp/nfr01-catalog-r1/result --execute
```

Không có `--execute` thì từ chối. Runner chỉ loopbackHTTP, kiểm fixture/profile/replica/hash, clean runtime, SHA thực chạy, Node22/PG14 và pool defaults. Token setup được login thật, không upload; token phải còn đủ lifetime cho toàn lượt. Fixture được đánh dấu consumed từ lần chạy đầu, kể cả failure; fresh schema/output cho lần khác.

`report.json` và `samples.jsonl` không có secret; scan trước chia sẻ. Request bodies/login response không được xuất. 20wave×500request đo +1warmup;500pre-established sockets; gate P95strict<500 vàzero unexpected errors. Report có `METRICS_PASS_PENDING_ENVIRONMENT_REVIEW`, FAIL hoặc INVALID; `fullNfr01Accepted=false` giữ đúng khi chưa đủ resource/scope review.

Giữ schema/volume để điều tra sau run. Gửi SIGTERM cho đúng PID SUT trong private metadata và dừng container test mình tạo; không kill process khác hoặc xóa volume. Nếu request timeout, chờ/quiesce SUT trước khi kiểm after-state; không trộn baseline sau timeout với lần mới.

## Gộp kết quả

```sh
node tests/sprint8/nfr01/aggregate.cjs /private/tmp/nfr01-summary.json /private/tmp/nfr01-catalog-r1/result/report.json
```

Truyền đủ57report cho19profile×3replica. Aggregator kiểm raw sample hash, tính lại percentile và yêu cầu coverage; chỉ một report thì liệt kê56phần còn thiếu. Không gộp khácSHA/tooling/dataset/protocol, không dùng median để giấu fail. Host/resource/reset và coverage các API ngoài profile vẫn cần peer; chưa có automatic full-system acceptance. Bộ48report/16profile thuộc nguồn chuẩn bị25/11, không relabel thành campaign mới.

## Files

- `plan.cjs`: deterministic dataset/profile/materializer/shape validators.
- `prepare.cjs`: tạo schema mới, reuse loader đã có, bổ sung isolated write fixtures.
- `source.cjs`: actual checkout SHA +runtime/tooling hashes, dirty state và private-path guards.
- `start-local.cjs`: application thật với default pool, runtime role và fixed clock.
- `engine.cjs`:500request transport, absolute deadlines, per-request latency/status/error and actual overlap.
- `run.cjs`: private setup, profile capture, warmup exclusion và report.
- `aggregate.cjs`: kiểm raw hashes/coverage/source trước tổng hợp.
- `api-probes.cjs`: audit router với DB/auth stub, không thay API acceptance.
- `controls.test.cjs`: negative/boundary/concurrency controls.
