# Tú — khung tải Sprint 7 D0, Refs #46 #45

> Cập nhật11/11/2026: [report tiếp tục](sprint7-tu-resume-20261111.md) có guard fix, fixture mới, EXPLAIN và prerequisite smoke. Backend0304f48 đã tồn tại; full-load mới vẫn NOT_RUN. Finding hiệu năng do reviewer công bố còn mở. Các checkpoint D0 dưới đây là lịch sử, không nhận thành kết quả full-load mới.

Trạng thái: **PREPARED / BLOCKED_API_NOT_IMPLEMENTED**. Không có kết quả baseline100/load1000 để kết luận NFR-05. Không dùng Closes #46. Baseline product main `1fa32e5480174afbb6274cf430481dc2e242990b`; nguồn contract/kế hoạch Quân `6bc3a483f6b7004f6e7b3436ada6fe028c098bfb`. Harness được viết local, chưa commit tại lượt D0.

## Đã kiểm thực tế

- Node24.19.0: `node --test tests/sprint7/load/*.test.cjs` đạt8/8. Đây là unit tests của generator/comparator, không phải evidence chức năng hay load. Đã kiểm format summary-export thật của k6 bằng một metric-only iteration; comparator hỗ trợ flat Rate.value và handleSummary.values.
- PG14.24 Docker riêng, ba schema mới với cùng seed/asOf tạo cùng fingerprint `7f64f7eef0ee39e40279b519d688f2b9083ca7383b7e513a1143a8f45a936590`. 1.000 user (900 student/100 instructor),100 course published,400 video,200 quiz,4.500 enrollments,9.000 submissions,36.000 answers,24.750 progress,18.000 watch; không rỗng đồng loạt. Không phải official expected hoặc playback browser thật.
- Guard seeder từ chối4 ca remote URL/schema public/private input sai mode/schema đã tồn tại; không ghi đè fixture cũ. Hash bcrypt tái sử dụng vẫn phải cost>=12 và khớp password16–72 byte.
- `check-core.cjs`: một student/instructor qua login, My Courses, course detail/progress, POST progress, watch start/update/retry và basic Analytics. Đạt, nhưng **fixture đã bị thay đổi**, cần schema mới/reset được kiểm trước run tải.
- k6 Docker1.4.0 inspect cả100/1000 đọc được cấu hình. Run D0 chỉ vào setup, login instructor/basic Analytics rồi dừng tại overview chưa tồn tại: exit108 `BLOCKED_API_NOT_IMPLEMENTED`, **0 workload iteration**. Trong kiểm runtime đã phát hiện/sửa threshold count: dùng Counter riêng, không đặt `count` trên Trend. Không chạy sáu full runs.
- EXPLAIN SQL S6 và backup/restore data drill nằm ở nhánh riêng `chore/SEC-ALL-01-sprint7-review`; không nhận chúng là hiệu năng API Sprint7.

## File và cách chuẩn bị

| File trong `tests/sprint7/load/` | Mục đích |
| --- | --- |
| `dataset.cjs` | Fixture tổng hợp xác định từ seed/asOf, không chứa mật khẩu |
| `seed-local.cjs` | Chỉ tạo schema mới trên loopback DB tên chứa test/qa; áp001–006, insert dữ liệu, ANALYZE và tạo runtime/operator riêng |
| `check-core.cjs` | Kiểm prerequisite nhỏ trước khi tích hợp; có mutation trên DB riêng |
| `workload.js` | k6 constant-vus, setup auth/preflight, luồng10 endpoint, metric chỉ steady |
| `compare.cjs` | Kiểm6 run envelopes và so median P95 từng endpoint/toàn workload |
| `*.test.cjs` | Các bất biến dataset và ca biên comparator |

Cài dependencies theo lockfile backend; dùng Node22 theo CI cho lượt evidence chính thức, ghi đúng phiên bản thực tế. Có thể đặt `S7_BACKEND_DIR=/absolute/backend` để dùng cache pg/bcrypt cùng lockfile; không thay nguồn app bằng code từ cache. Không thêm dependency vào backend/shared CI trong nhánh này.

Private JSON đầu vào phải ngoài repository, đường dẫn tuyệt đối, mode0600. Các trường: `databaseUrl` (owner của **DB local test riêng**, credential private), `schema` dạng `s7_tu_<suffix>`, `password` ngẫu nhiên ít nhất16 ký tự cho các account test, `seed`, `asOf` UTC cố định. Không sử dụng tài khoản thật. `passwordHash` tùy chọn để giữ nguyên hash bcrypt khi tái tạo; nếu truyền, phải khớp password. Output chứa role credentials/test passwords/hash nên cũng private mode0600, không vào Git/log/chat.

```sh
node tests/sprint7/load/seed-local.cjs /absolute/private/input.json /absolute/private/fixture.json
node tests/sprint7/load/check-core.cjs /absolute/private/fixture.json http://127.0.0.1:3000
```

Đợi DB healthy trước seed. Schema có sẵn hoặc output có sẵn sẽ bị từ chối; script không drop/reset schema tồn tại. Nếu setup lỗi chỉ dọn schema/roles mới do chính lượt đó tạo. Không tự cleanup hoặc reset DB dùng chung. Bcrypt hash một lần rồi dùng cho account synthetic, không giảm cost12.

Cấu hình SUT lấy `connections.runtime` và `pgOptions` trong private output, JWT secrets riêng hợp lệ, transportTCP; giữ pool5 mặc định khi hai lượt so sánh. Operator không dùng cho HTTP. `sourceSha` trong output là code lúc tạo fixture; **SHA SUT/harness thực chạy phải ghi riêng**, không suy ra API revision từ fixture.

Docker k6 chạy với UID/GID chủ sở hữu private files. Ví dụ với UID1000 trong môi trường D0:

```sh
docker run --rm --user 1000:1000 --network host \
  -v /absolute/repo/tests/sprint7/load:/scripts:ro \
  -v /absolute/private:/private \
  grafana/k6:1.4.0 inspect \
  -e PRIVATE_FIXTURE=/private/fixture.json -e VUS=1000 /scripts/workload.js
```

`inspect` chỉ kiểm phần init/config. Setup/run mới kiểm dependency API/threshold thực. File JSON/log chỉ ghi ra mount private; không dùng `--http-debug`, không export setup data chứa bearer token. `BASE_URL` bị giới hạn HTTP loopback; cần review guard nếu sau này dùng máy test riêng được chỉ định. Không sửa guard để trỏ Neon/shared production.

## Luồng tải và phép đo

100 VU:90 student/10 instructor;1000 VU:900/100. Không phải1.000 browser hoặc1.000 request đồng thời. Mỗi VU dùng identity riêng, student rotate5 course đã enroll; instructor dùng course sở hữu. Think3 giây sau mỗi request. Request timeout30s; response body có kiểm shape/success, không chỉ health. Binary video/CDN không thuộc workload.

Student: GET `/me/courses` → GET course detail để đọc lesson progress → POST watch-session mới → POST `/lessons/{id}/progress` → PUT watch counter/ended → retry cùng counter. **Không có GET lesson-progress trong main**, không dùng route giả. Counter tính từ wall clock sau acknowledgement, cố ý đếm thiếu khoảng chờ đầu, không nhân playbackRate hoặc suy từ media position. Đây là telemetry mô phỏng.

Instructor: basic Analytics → overview → videos → quizzes → risk-students. Quân/An cần review flow/DTO trên API mới trước lượt chính thức; shape checks không thay expected nghiệp vụ độc lập của Linh. Preflight401/login/contract sai là INVALID setup; overview404 là BLOCKED; flag disabled503 có code đúng là BLOCKED. Auth login làm trong setup ngoài metric mục tiêu; mỗi JWT phải còn>=450s trước chạy, nếu thiếu thì abort thay vì gây401 giả.

Mỗi run390s: warmup60 +steady300 +cooldown30; gracefulStop30 để kết thúc request. Metric `s7_*` chỉ lấy response hoàn tất trong steady; standard `http_req_duration` có cả setup/warmup/cooldown nên **không dùng để so mục tiêu**. `s7_samples_<endpoint>` ghi số mẫu; `s7_steady_identities` chỉ là kiểm số identity từng xuất hiện, **không chứng minh duy trì1000VU suốt cửa sổ**. Phải kèm monitoring time series.

Khi API đủ và máy tải đã được nhóm xác nhận, command run có dạng sau; không chạy trên fixture đã smoke/mutated:

```sh
docker run --rm --user 1000:1000 --network host \
  -v /absolute/repo/tests/sprint7/load:/scripts:ro \
  -v /absolute/private:/private \
  grafana/k6:1.4.0 run \
  -e PRIVATE_FIXTURE=/private/fixture.json -e VUS=100 \
  -e BASE_URL=http://127.0.0.1:3000 \
  --summary-export=/private/pair1-100-summary.json /scripts/workload.js
```

Lặp3 cặp100/1000, mỗi run xuất phát dataset cùng seed/asOf và passwordHash trên schema test mới; kiểm counts/fingerprint và invariant trước/sau, không reuse state đã ghi. Schema alias/role credential có thể khác giữa run nhưng cấu hình logic/index/query/data phải tương đương; normalize schema alias khi hash index/config, không hash password vào report công khai. Không áp grants/migration trong lúc đo.

Ghi exact SUT SHA và hash script, runtime/DB/pool/index, CPU/RAM SUT/DB/generator, DB connections/error/throughput, duy trìVU và thời điểm cả6 run. Login1000 account/setup copy có thể tốn CPU/RAM; generator và SUT cùng máy gây nhiễu nên phải được theo dõi/đánh giá trước. Không đủ resource/duy trìVU, reset sai hoặc metadata thiếu =>INVALID, không nhận sản phẩmPASS/FAIL.

## Comparator và kết luận

Private input cho `node tests/sprint7/load/compare.cjs /absolute/private/six-runs.json` là array6 `{meta,summary}`. `summary` là JSON từ `--summary-export`. `meta` gồm:

- `pair`:1/2/3; `vus`:100/1000.
- Giống nhau ở6 run: `sourceSha` của SUT, `scriptSha256`, `configSha256`, `hardwareSha256`, `indexSha256`, `datasetFingerprint`, `k6Version`.
- `targetType:"isolated_test"`, `warmupSeconds:60`, `steadySeconds:300`, `cooldownSeconds:30`, `thinkSeconds:3`.
- `fixtureResetVerified:true`, `monitoringValid:true`, `evidence:["đường dẫn report reset/monitoring/invariant đã review"]`. Các cờ phải dựa trên evidence thật; comparator không tự chứng minh monitoring bằng cách đọc cờ.

Comparator từ chối thiếu cặp/metadata/mẫu/identity; từng run failures<1%, checks>=99%; so median của3 P95 ở100/1000 cho từng endpoint và toàn workload. Suy giảm `(P95_1000/P95_100 -1)*100` phải **<20%**, đúng20% làFAIL; không gộp endpoint nhanh để che endpoint chậm. Các fixture PASS trong unit test chỉ kiểm thuật toán.

Cần review resource/reset evidence thủ công trước khi dùng kết luận comparator trong report. K6 chỉ có threshold absolute per-run; thoát0 riêng một run không chứng minh NFR-05. NFR-01 (<500ms ở500 request đồng thời) thuộc #49/Sprint8, chưa được phép kiểm này chứng minh.

Bước tiếp: Quân bàn giao exact API SHA và hỗ trợ flow; An đối chiếu request UI; Linh review tiêu chí/report. Sau đó smoke scope nhỏ có cấu hình riêng, xác nhận máy và chạy6 full runs ngoài CI. Nhánh này không tự thêm smoke vào workflow chung, không đóng #46 trước khi có evidence/peer review đủ AC.
