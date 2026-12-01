# Baseline candidate NFR-01 — 4 profile, replica 1

**METRICS_PASS_PENDING_ENVIRONMENT_REVIEW**. Bốn profile đều đạt metrics ở lượt này; **chưa kết luận toàn NFR-01 PASS**. Candidate/application/tooling `94b3f4127e9e34a51236275013eb861c8b98e12f`, chưa phải release cuối đã merge. Không thay nguồn #46 b521e7f hoặc nhận thành campaign 1.000 VU.

**Finding mới: [probe500login](login-single-wave/README.md) FAIL trên envelope2CPU**: 236HTTP200,264timeout30s, không request nào dưới500ms. Đây là probe một wave, không cộng vào bốn campaign reports bên dưới. bcrypt12 giữ nguyên; NFR-01 chưa được nghiệm thu dù các profile đọc đạt.

| Profile | Endpoint | Request đo | P95 (ms) | Lỗi | Concurrency |
| --- | --- | ---: | ---: | ---: | --- |
| catalog | GET /courses?page=1&limit=20 | 10.000 | 202,49 | 0 | 500/wave hợp lệ |
| course_progress_self | GET /courses/{courseId}/progress | 10.000 | 316,99 | 0 | 500/wave hợp lệ |
| lesson_read_student | GET /lessons/{lessonId} | 10.000 | 298,32 | 0 | 500/wave hợp lệ |
| course_progress_owner | GET /courses/{courseId}/progress?studentId={studentId} | 10.000 | 288,28 | 0 | 500/wave hợp lệ |

Tất cả path ở bảng trên nằm dưới `/api/v1`. Tổng **40.000 request đo + 2.000 warmup**; login/health setup nằm ngoài cửa sổ đo. Mỗi profile dùng schema/output mới, 1 warmup wave + 20 wave đo, 500 socket HTTP/1.1 keep-alive preconnect. Latency từ invocation đến parse xong body, gồm queue/network; deadline 30s. Từng measured wave ghi đủ 500 overlap, không dùng 500 RPS hoặc 500 VU làm đơn vị thay thế. Tất cả measured request ở bốn profile dưới 500ms. Raw vẫn giữ warmup với phase riêng.

## Môi trường và baseline

- Docker Desktop 4.60.1/Engine29.2.0 trên Mac chính của Quân; Engine Linux arm64, kernel6.12.67-linuxkit, 8 logicalCPU, capacity8.217.600.000bytes RAM. Đây là host đo candidate trong VM Docker, không phải máy Linux bare-metal hoặc host cá nhân của Tú.
- Node22.23.5 cho generator và SUT, PostgreSQL14.24 test riêng. Từ image candidate Backend, image công cụ chỉ thêm Git2.39.5 để `source.cjs` xác minh source; image ID trong `topology.json`. Mã API/migrations/pool/workload không sửa.
- SUT và generator chạy ở container riêng, mỗi container **2CPU/768MiB, FD4096**. DB test **2CPU/1536MiB**. Cùng network namespace DB để giữ guard127.0.0.1, PID/cgroup namespace riêng. Các stack nền được giữ và ghi `topology.json`/`docker-stats.jsonl`, không dừng ứng dụng khác để làm đẹp số đo.
- Nguồn là shallow local clone sạch của candidate. `backend/node_modules` symlink đến dependency production đã cài trong image; chỉ `.git/info/exclude` của clone private nhận đường dẫn dependency này. Không sửa tracked `.gitignore`, `source.cjs` hoặc guard; runtime/tooling clean/hash nằm trong từng report. Attempt prepare đầu từ chối vì symlink bị Git xem là untracked; chưa tạo fixture hoặc phát request đo ở attempt đó.
- Dataset `s8-nfr01-v1`, clock `2026-11-25T00:00:00.000Z`, fingerprint `4e4b2cd731680a2045e0fce819102bff9952b5e9a50839a259a28e15743aed81`. 1.000 users, 2.200 courses, 19.500 submissions và các counts còn lại trong report. Dữ liệu này synthetic, không thay oracle nghiệp vụ accepted.
- `before.json`/`after.json` giữ counts + hash **tất cả cột của 16 bảng**, roles và grants: bốn profile đều không thay dữ liệu/quyền. Không export fixture/config/password/hash mật khẩu/token. Roles/grants/baseline acceptance vẫn cần peer, không đổi `baselineClean=null` từ việc counts/hash khớp.
- Pool mặc định5, connect20s, idle10s; không override statement timeout; giữ logging. Metadata ghi PG settings và logical index hash. SUT pool queue có thời điểm lên495; đây là queue của burst500 trên pool5, metrics hiện vẫn dưới ngưỡng. Không tăng pool hoặc sửa query chỉ vì quan sát có queue.

## Hồ sơ mỗi profile

- `report.json` + `samples.jsonl`: source/runtime/tooling hashes, request timing/status/error, warmup/measured phase, wave overlap, percentiles và sample SHA.
- `pool.jsonl`: SUT CPU/RSS/event loop và total/idle/waiting của pool.
- `db-monitor.jsonl`: DB counters, connections/waits/locks, timestamp; không có query text hoặc credential. Counters DB-wide, runtime activity lọc role của profile; ghi rõ phạm vi này.
- `docker-stats.jsonl`: CPU/memory/network/blockIO của các container đang chạy; ghi timestamp đầu/cuối mỗi lần lấy mẫu. Sampling có overhead/gaps thực, cần peer; không tự tuyên bố bộ tạo tải đã được qualification toàn diện từ một con số event-loop.
- `topology.json`, `before.json`, `after.json`, `qualification.json`: giới hạn/identity, baseline và kết luận có giới hạn.

[Partial aggregate](partial-summary.json) đã kiểm sample hashes và tính lại metrics: **4/57 reports, còn thiếu53**; `allProfileMetricsPass=false`, `fullNfr01Accepted=false`. 15 profile chưa chạy; replica2/3 của bốn profile cũng chưa chạy. Các profile/replica còn lại và scope API ngoài harness không được ghi PASS.

Đây là coverage của **candidate94b3f412**, không phải 4 lượt official của một release cuối đã freeze. Nếu SHA/envelope đổi, không mang bốn report này sang cộng với nguồn mới; aggregator từ chối trộn binding. Campaign trên nguồn mới cần đủ57 report riêng, hoặc một quyết định delta/source được review bằng quy trình rõ ràng trước đó; không tự bỏ guard hoặc sửa SHA trong report.

[Controls Linux](linux-controls-observation.json) là 7/7 controls synthetic trên Node22; nguồn stdout được mô tả đúng giới hạn. [Postflight](environment-postflight.json) là quan sát môi trường sau đo, không phải preflight/run mới hoặc con số tài nguyên rảnh trong toàn cửa sổ đo.

## Tiếp theo

Tú peer giới hạn/tải nền/gaps/generator/DB/baseline và phạm vi coverage. Chỉ tiếp tục campaign trên nguồn/envelope đã nhận, tạo schema mới cho từng report; không tái dùng bốn fixture qualification đã consumed. Đo đủ19×3 trước kết luận metrics toàn bộ và giữ các API ngoài scope trong review. Khi có endpoint không đạt, giữ baseline, tìm query/lock/CPU từ số đo, sửa qua PR rồi đo lại phần bị ảnh hưởng với cùng dataset/envelope. Các endpoint đã đo chưa đòi hỏi thay đổi tối ưu.
