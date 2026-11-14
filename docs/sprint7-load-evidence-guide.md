# Tú — thu bằng chứng readiness tải, không thay kết quả NFR-05

Refs #46 #45. Công cụ mới độc lập với `workload.js`/`compare.cjs`; không đổi thời lượng390s hoặc ngưỡng tải chính thức. CLI không chạy k6, không seed/reset, không dừng process/container và không ghi SQL. `purpose:"plumbing"` là kiểm đường thu bằng chứng tối đa30s, không phải baseline100/tải1000.

## Công cụ và dữ liệu thực sự thu

- `node scripts/sprint7-load-evidence.cjs snapshot CONFIG OUTPUT before|after|plumbing`: kiểm đúng DB/schema/UTC trong transaction `REPEATABLE READ READ ONLY`; chụp16 bảng, count/hash, catalog index chuẩn hóa schema và ba invariant progress/watch/enrollment. Đối chiếu count/hash **các cột seed xác định** với `buildDataset(seed,asOf)`; fingerprint do fixture khai báo phải khớp generator. Inventory giữ microsecond PostgreSQL, không rút về millisecond.
- `node scripts/sprint7-load-evidence.cjs monitor CONFIG OUTPUT`: lấy host `/proc`/cgroup, từng role generator/SUT/DB được cấu hình, PG database counters/connections/wait, VU thật từ k6 JSON và queue depth của pool SUT nếu được cung cấp. Có timestamp, thời gian lấy mỗi sample, phần thiếu và hạn chế.
- Report ghi Git HEAD, dirty state, hash các file Backend/migration/workload và collector/helper/dataset/seeder/comparator, hash settings **được khai báo**, DB/schema/PG version **quan sát thực**. `workloadFile` phân biệt file smoke với workload chính thức. Hash phần cứng quan sát từ host/cgroup và giới hạn role được ghi riêng.

**Không tự ký baseline sạch:** khi seeded fields/invariant khớp, `seededFieldsMatch:true`, `baselineClean:null`, trạng thái `SEEDED_FIELDS_MATCH_REQUIRES_BASELINE_REVIEW`. Cần đối chiếu trace tạo fixture mới và full inventory/default fields. Nếu fixture đã smoke/admin hoặc nội dung seed khác, `baselineClean:false`, `NOT_CLEAN_OR_NOT_SEED_EQUIVALENT`. Không nhận `fixture.fingerprint` hoặc các cờ tự đặt thành bằng chứng reset.

Inventory/count bao16 bảng nhưng loại `password_hash` khỏi nội dung băm; không phải kiểm toàn bộ credential. Seeder/auth private kiểm phần password riêng, không công bố hash mật khẩu hoặc dùng việc seeded fields khớp để nhận mọi cột đều sạch.

## Cấu hình private

CONFIG, fixture, k6 JSON và pool sample phải nằm ngoài checkout, trong thư mục của người chạy mode0700; các tệp mode0600. Đường dẫn tuyệt đối; không dùng symlink tới tệp hoặc repo. OUTPUT phải mới: CLI dùng `wx` và0600, không ghi đè; lỗi thu được giữ dưới mã an toàn, không in driver message/credential.

Ví dụ CONFIG không chứa credential; connection lấy từ fixture private của seeder trên DB test loopback:

```json
{
  "purpose": "plumbing",
  "runId": "tu-load-readiness-smoke",
  "fixtureFile": "/workspace/work/tu-s7-load-private/fixture.json",
  "workloadFile": "tests/sprint7/load/smoke.js",
  "application": {
    "poolMax": 5,
    "advancedAnalyticsEnabled": true,
    "databaseTransport": "tcp"
  },
  "durationSeconds": 30,
  "intervalMs": 1000,
  "participants": {
    "generator": {"kind": "docker", "container": "edutrack-s7-tu-smoke"},
    "sut": {"kind": "pid", "pid": 12345},
    "db": {"kind": "docker", "container": "edutrack-s7-tu-resume"}
  },
  "k6JsonFile": "/workspace/work/tu-s7-load-private/k6.json",
  "poolSampleFile": "/workspace/work/tu-s7-load-private/pool.jsonl"
}
```

PID/container trong ví dụ phải được thay bằng process/container **thực sự giữ role đó**. Để trống role chưa có sẽ ghi `UNAVAILABLE`; không đặt PID collector thay cho SUT/generator. Container chỉ dùng tên test `edutrack-...s7/test/qa...`; Docker CLI luôn chọn local Unix socket, bỏ endpoint/context/TLS selectors, giữ Docker credential/config hiện có.

Nếu cần URL override để dùng role quan sát riêng, `databaseUrl` chỉ được khai báo trong CONFIG private; chỉ PostgreSQL loopback, tên DB chứa test/qa, không query/fragment. Pool collector max1, statement timeout10s, connection timeout5s, default transaction read-only, search_path chỉ schema `s7_tu_*` đã xác nhận. Không dùng `pgOptions` tùy ý hoặc URL từ môi trường.

## Nguồn metrics và giới hạn

- **PID:** cumulative CPU ticks, RSS, start-time identity và cgroup v2 nếu đọc được. Một PID không bao hết child processes/remote services; giữ bố trí máy rõ ràng. PID reuse được đánh dấu.
- **Docker:** số liệu `stats --no-stream`, image/container identity/start time và giới hạn CPU/RAM được allowlist từ inspect; không đọc/in Env/Args/credential. Stats identity phải khớp inspect; restart/replacement giữa samples được đánh dấu. Không tự pull/build/run container.
- **Host:** chỉ host và collector cgroup; không suy host sample chứng minh đủ generator/SUT/DB. Quy đổi CPU cumulative ticks phải dùng delta và USER_HZ tương ứng; Docker CPU% dùng quy ước multicore của Docker.
- **PG:** database-wide cumulative transactions/IO/rows/deadlocks và connections/active/server-side waits, có cả observer và schema khác trong DB đó. `waiting` của PG **không phải** node-pg pool queue hoặc thời gian đợi pool của ứng dụng. Request error/throughput và latency lấy từ k6/application, không suy từ transaction count.
- **k6 VU:** ghi JSON output thật với `--out json=/private/k6.json`, bảo đảm0600 và đường dẫn host/container trỏ cùng tệp. Collector chỉ xuất `Point` metric `vus` có timestamp UTC/value, không copy tag/request/token. Đọc cuối1MiB; thiếu point hoặc quá cũ/tương lai sẽ ghi thiếu/stale. Không lấy `s7_steady_identities`, configured VUs hoặc host CPU làm bằng chứng duy trì VU. JSON output có overhead; giữ output settings tương đương giữa các run.
- **Pool:** tùy chọn sampler trong đúng process SUT ghi JSON hoặc JSONL private mỗi giây, ví dụ `{"capturedAt":"2026-11-12T12:00:00.000Z","totalCount":5,"idleCount":2,"waitingCount":3}`. Collector đọc cuối64KiB/point hoàn chỉnh mới nhất, chỉ copy timestamp và ba số nguyên không âm; idle không vượt total. Queue depth không đo latency chờ connection. Ghi hash launcher/sampler và liên kết SUT PID riêng để review nguồn.
- **Timing:** `intervalMs` là khoảng chờ giữa các vòng, không cam kết nhịp1Hz. Docker/PG chậm làm khoảng sample dài; dùng `at`, `sampleDurationMs`, elapsed thực tế. Missing/stale/identity changes đều giữ trong `omissions`; không biến thành PASS bằng bỏ samples.
- **Hash cấu hình/source:** config app là khai báo, không chứng minh env của SUT đang chạy; hash filesystem không attest process đã load hoặc nội dung node_modules. Giữ SUT launch trace/PID/SHA/package lock tương ứng; không ghi env/credential để chứng minh.

## Trình tự kiểm nhỏ và lượt chính thức

1. Trên DB test riêng đã được xác nhận, tạo fixture **mới** bằng seeder hiện có; giữ seed/asOf, log/hash nguồn không nhạy cảm. Không seed lại schema hoặc DB đang có dữ liệu. Snapshot trước phải gắn với chính fixture sẽ chạy, trước mọi HTTP mutation.
2. Chạy snapshot `before` với OUTPUT mới; review seeded fields, inventory/default fields, index và invariant. Nếu kiểm plumbing trên fixture cũ đã mutated thì ghi NOT_CLEAN; không gọi nó baseline.
3. Start SUT/runtime và generator riêng theo điều phối; khởi động monitor quanh **smoke riêng** đã giới hạn, sử dụng PID/container thực và JSON/pool samples thật. Không đổi official workload hoặc thresholds để làm smoke.
4. Khi generator kết thúc, snapshot `after` cùng schema. Mutation progress/watch là dự kiến; đối chiếu các bảng ảnh hưởng, invariant, trace và số request. Không yêu cầu toàn bộ hash trước/sau bằng nhau cho workload có ghi.
5. Report plumbing chỉ kết luận đường thu hoạt động/thiếu gì. CLI luôn `fullLoadResult:false`, `CAPTURED_REVIEW_REQUIRED`, không phát `monitoringValid:true` hoặc `fixtureResetVerified:true`.
6. Full load cần nhóm chốt máy/SUT/DB/generator và revision/config. Dùng `purpose:"run"`, `pair:1|2|3`, `vus:100|1000`, monitor tối đa600s đủ bao warmup/steady/cooldown; cả sáu lượt dùng dữ liệu logic sạch tương đương. Không chạy full load từ guide này nếu chưa qua readiness. Bản official390s và tiêu chí failures<1%, checks≥99%, median P95 suy giảm<20% giữ nguyên.
7. Chỉ tạo envelope cho comparator **sau review** raw summary ↔ source/config/hardware/index ↔ reset/invariant ↔ time series và VU trong steady. Hai cờ comparator phải trỏ tới evidence đã review; collector không tự dựng envelope PASS. Finding cũ không được thay bằng smoke mới hoặc gán nguồn thành main khác.

Unit safety không kết nối DB: `node --test tests/sprint7/load/evidence.test.cjs`. Integration/smoke phải báo exact source/hash và môi trường của lượt đó riêng; không sửa report lịch sử.

## SUT/smoke nhỏ đã bổ sung

`node tests/sprint7/load/start-local.cjs FIXTURE INFO_OUTPUT POOL_OUTPUT` đọc fixture0600 ngoài repo, xác minh runtime URL cùng host/DB và role schema_runtime, bind API loopback cổng mới. Pool5, clock asOf fixture cố định, token secrets ngẫu nhiên trong memory. INFO/pool outputs mới0600; không ghi đè. `INFO_OUTPUT` có PID/baseUrl/settings; poolJSONL mỗi1s phát từ chính process. Dừng đúng process vừa tạo bằng SIGTERM khi xong; fixture được giữ.

`tests/sprint7/load/smoke.js` là k6 **10VU ×1iteration**, maxDuration40s/gracefulStop5s, think3s. Chín student và một instructor dùng identity/course hợp lệ từ fixture1000account. Nó kiểm login, MyCourses/detail/progress/watch/update/retry và5instructorGET. Login nằm trong từng VU, token chỉ ở memory; không trả qua setup_data. Lượt này chỉ kiểm transport/collector, không có steady300s và không đo mục tiêu P95 NFR-05.

Ví dụ generator sau snapshot before, chạy monitor song song; điền BASE_URL từ INFO thực, private files và UID/GID đúng người chạy:

```sh
docker --host=unix:///var/run/docker.sock run --rm \
  --name edutrack-s7-tu-smoke --network host --user 1000:1000 \
  --cpus=0.5 --memory=256m \
  -v /absolute/repo/tests/sprint7/load:/scripts:ro \
  -v /absolute/private:/private \
  grafana/k6:1.4.0 run \
  -e BASE_URL=http://127.0.0.1:PORT_FROM_INFO \
  -e PRIVATE_FIXTURE=/private/fixture.json \
  --out json=/private/k6.json \
  --summary-export=/private/summary.json /scripts/smoke.js
```

Precreate JSON/summary files0600 trong private0700 và chỉ dùng file mới của chính lượt này. Kiểm tên container chưa tồn tại; không dừng/xóa container người khác. `--network host` ở đây chỉ để kết nối API loopback test, không dùng bypass chính sách outbound. Giữ proxy/CA/environment của cloud khi pull image; pin image digest trong verification.

Raw k6 summary của script có setup trả token có thể chứa `setup_data`; luôn giữ private, không đăng nguyên file. Bản công bố chỉ lấy allowlist `metrics`/`root_group` và scan private values/JWT/connection URI. Smoke mới không đưa token qua setup, nhưng quy tắc kiểm output vẫn áp dụng. Không giảm bảo vệ của official workload hoặc sửa ngưỡng để nhận PASS.
