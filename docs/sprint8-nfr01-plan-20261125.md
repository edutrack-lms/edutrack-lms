# NFR-01 — phép đo 500 request đồng thời, 25/11/2026

Refs #49. Nguồn yêu cầu: [SRS NFR-01](SRS_Topic_16.md), API nghiệp vụ trừ streaming, dưới tải 500 request đồng thời phải có ít nhất95% số lần gọi <500ms. Gói này **chuẩn bị phép đo**, chưa có kết quả tải sản phẩm hoặc quyết định tối ưu. Cập nhật01/12: hai GET API-01 có implementation và ba profile mới, tổng19profile/18operation; evidence16profile ngày25/11 giữ nguyên nguồn. [Audit API lịch sử](sprint8-api-audit-20261125.md), [harness/lệnh chạy](../tests/sprint8/nfr01/README.md).

## Phạm vi đã chốt

Mỗi profile đo riêng tại500 request đồng thời, không dùng mixed aggregate để che endpoint chậm. Có18operation:13operation SRS12.1 và5API đọc bổ sung UI đang dùng. Progress có hai profile self/owner, nên tổng19profile. Không gửi404 hoặc dùng nhầm student/owner rồi đếm như request nhanh thành công.

| Profile | Operation (prefix `/api/v1`) | Actor và expected status |
| --- | --- | --- |
| login | POST `/auth/login` | Public, credentials synthetic hợp lệ →200 |
| catalog | GET `/courses?page=1&limit=20` | Public →200 |
| course_create | POST `/courses` | Instructor tạo course draft mới →201 |
| course_detail | GET `/courses/{courseId}` | Student đã enroll →200, có content/progress |
| lesson_read_student | GET `/lessons/{lessonId}` | Student đã enroll →200, đúng lesson/course và video ready |
| course_progress_self | GET `/courses/{courseId}/progress` | Student tự đọc →200, đúng student/course và summary |
| course_progress_owner | GET `/courses/{courseId}/progress?studentId={studentId}` | Instructor owner, target student thực sự enrolled trong khóa đó →200 |
| enroll | POST `/courses/{courseId}/enroll` | Student chưa enroll target →201 |
| progress_write | POST `/lessons/{lessonId}/progress` | Student đã enroll, watchedSeconds=3 →200 |
| quiz_start | POST `/quizzes/{quizId}/attempts` | Student, chưa có active attempt ở quiz riêng →201 |
| quiz_submit | POST `/submissions/{submissionId}/submit` | Student có in-progress submission riêng, chọn đáp án đúng →200, score100/passed=true |
| result_read | GET `/submissions/{submissionId}` | Owner student, submission đã submitted →200 |
| analytics_basic | GET `/courses/{courseId}/analytics?page=1&limit=20` | Instructor owner →200 |
| risk | GET `/courses/{courseId}/risk-students?page=1&limit=20&riskLevel=ALL` | Instructor owner, flag bật →200 |
| my_courses | GET `/me/courses?page=1&limit=20` | Student →200 |
| quiz_read | GET `/quizzes/{quizId}` | Student đã enroll, quiz published →200 |
| overview | GET `/courses/{courseId}/analytics/overview` | Instructor owner →200 |
| videos | GET `/courses/{courseId}/analytics/videos?page=1&limit=20` | Instructor owner →200 |
| quizzes | GET `/courses/{courseId}/analytics/quizzes?page=1&limit=20` | Instructor owner →200 |

Login là profile đo riêng; login chuẩn bị token cho profile khác nằm ngoài cửa sổ đo. Không tính streaming/media bytes, UI browser, `/health`, lỗi quyền có chủ đích hoặc thiếu tài nguyên thành latency thành công. Watch start/update, auth register/me, quiz history/authoring và các mutation course/module/lesson khác ngoài19profile chưa được bao phủ; kết luận chỉ áp dụng phạm vi này, chưa đại diện toàn bộ API của hệ thống.

## Dataset và tính lặp lại

- Seed **`s8-nfr01-v1`**, clock **`2026-11-25T00:00:00.000Z`**; fingerprint logical **`4e4b2cd731680a2045e0fce819102bff9952b5e9a50839a259a28e15743aed81`**.
- 1.000 account synthetic (900 student/100 instructor), dùng500student khác nhau cho các profile học viên; instructor profile có100owner, mỗi owner phục vụ5slot. Reuse builder của #46 làm nền dữ liệu nhưng seed/clock/fingerprint/profile độc lập; không thay nguồn #46.
- Sau mở rộng:2.200course,100module,1.440lesson,400video,1.040quiz,1.640question,3.280option,4.500enrollment,19.500submission,36.000answer +36.000answer_option,24.750progress,18.000watch. Catalog có cả course benchmark enrollment rỗng và100course core có dữ liệu; analytics target là course core của owner.
- Mỗi wave có500enrollment pairs mới,500start-attempt pairs chưa dùng và500submission in-progress riêng. Warmup có fixture riêng; không reuse active attempt200 hoặc submit retry để giả write mới201. Quiz bổ sung là optional, giữ denominator required lessons của nền.
- Tạo **schema mới cho mỗi profile × replica**, tổng19×3=57schema nếu thực hiện đủ campaign. Không reset schema/volume đã có. Ba profile mới tái dùng rows hiện hữu nên counts/fingerprint tables không đổi; matrix thêm mapping ownerStudentId và phải kiểm binding mới. Counts/fingerprint chỉ xác nhận phần declared rows; default columns, indexes, role grants, nguồn seed và trace tạo mới vẫn cần kiểm baseline trước nghiệm thu (`baselineClean=null` cho đến khi review).
- Mọi password/token/DB URI/config ở thư mục private0700, file0600 ngoài repo. Seeder chỉ chấp nhận loopback DB có tên test/qa và schema `s7_tu_nfr01_*`; prefix s7_tu_ là tương thích loader đã review, không biến lượt này thành campaign #46.

## Môi trường và cấu hình

Target đo riêng, Linux generator/SUT và PostgreSQL14 test qua TCP; generator và SUT dùng **Node22**. Chưa có hạ tầng public được chọn; không dùng Neon chung. Một host Linux/container riêng có thể dùng để qualification nếu thu đủ giới hạn và monitoring; kết quả phải ghi topology/tài nguyên thực tế. Không gán envelope2CPU/8GiB lịch sử của Tú cho host khác hoặc suy minimum hardware từ chuẩn bị này.

SUT dùng application thật, runtime role hạn chế, advanced flag bật, clock DI theo fixture. Pool giữ default sản phẩm: **max5, connectionTimeout20.000ms, idleTimeout10.000ms**, không dùng override timeout5s/statement_timeout30s của harness #46. Metadata ghi PostgreSQL settings hiệu dụng và index catalog hash; không tăng pool, thêm index hoặc migration007 khi chưa có số đo.

Trước đo phải ghi alias generator/SUT/DB, OS/kernel, CPU/RAM/limits, FD limits, Node/PG/image/dependency hashes, topology/network, PID/start/container bindings, DB/index/settings, release SHA và hash runtime/tooling. Runtime dirty/source drift bị chặn. Report ghi `checkoutSha` thực chạy và `toolingUncommitted` nếu có; không gắn kết quả vào SHA tương lai.

Preparation smoke trên máy Quân dùng Node24.19.0/PG14 chỉ kiểm loader và16happy-path profile; **không phải envelope Node22 hoặc benchmark NFR-01**. Runner đo từ chối generator/SUT ngoài Node22 hoặc PG ngoài14.

## 500 request đồng thời được tạo và kiểm thế nào

1. Preconnect500HTTP/1.1 sockets ở loopback theo batch nhỏ trước khi đo, tránh nhầm SYN/backlog burst với API latency. Ghi `connectionSetupMs`; thời gian TCP setup ban đầu bị loại khỏi profile keep-alive; nếu có reconnect trong wave thì thời gian đó vẫn nằm trong request latency. Cold TCP/TLS/public-network latency là phạm vi khác phải đo riêng nếu target yêu cầu.
2. Một warmup wave500request, không tính vào percentile. Sau đó20wave đo, mỗi wave phát500request cùng lượt, không think-time. Chỉ chuyển wave sau khi cả500request trước đã settle; đây là **burst-concurrency protocol**, không tự gọi là sustained500 trong300giây.
3. HTTP Agent `maxSockets=maxTotalSockets=maxFreeSockets=500`; không dùng `http.batch()` mặc định10 hoặc500VU có sleep. Client ghi số request đã gửi body nhưng chưa nhận/parse hết response, `wirePeak` và thời gian overlap tại500. **Mỗi wave đo phải đủ500 và overlap>0**, thiếu thì INVALID. Đây là500HTTP requests outstanding, không phải500DB queries chạy song song; pool5 vẫn giữ nguyên.
4. Mỗi request đo bằng monotonic clock từ invocation đến nhận hết body/JSON, gồm chờ Agent, network và server/DB. Deadline30s bao cả queue; timeout, transport failure, response bị cắt, status/body sai đều giữ trong sample và error count. Không chỉ lấy latency của response200.
5. Lưu `samples.jsonl` và hash: profile/replica/wave/index/start-offset/elapsed/status/error. Không lưu auth header, raw body, token hay response login. SUT thu pool/process samples; generator ghi CPU/RSS/event-loop P99. Các snapshot này chưa thay resource/reset/monitoring qualification đầy đủ.

Chọn cơ chế request-slot vì k6 constant-VUs điều khiển số VU, còn sleep và iteration duration ảnh hưởng tải; tham khảo [k6 constant-VUs](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/constant-vus/). Cách giới hạn sockets/queue theo [Node HTTP Agent](https://nodejs.org/api/http.html#class-httpagent), đồng hồ monotonic theo [Node performance.now](https://nodejs.org/api/perf_hooks.html#performancenow). Harness chỉ dùng API có sẵn từ trước Node22.

## Ngưỡng và kết luận

- Mỗi profile/replica có **10.000 measured requests**, không gồm500warmup. Ba replica độc lập, cùng nguồn/dataset/envelope.
- P95 theo nearest rank `sorted[ceil(0.95*N)-1]`; **P95 <500ms**, đúng500ms là FAIL. Đồng thời ít nhất95% request <500ms. Gate chất lượng riêng đã chốt: **zero unexpected status/body/transport errors**; không nhận500lỗi nhanh là đạt tốc độ.
- Mỗi endpoint **và mỗi replica** phải đạt. Không lấy median ba replica hoặc overall gộp để che một route/replica fail.
- `INVALID` khi không đủ concurrency, sample/hash/source drift hoặc setup thất bại. Có metrics đạt vẫn là `METRICS_PASS_PENDING_ENVIRONMENT_REVIEW`; không tự chứng nhận host/resource/reset, baseline hoặc toàn NFR-01.
- Các API ngoài19profile phải được chốt scope/coverage trước khi ký nghiệm thu NFR-01 toàn hệ thống. Hai GET API-01 đã có code trong candidate nhưng chưa có benchmark. Không coi controls, smoke hoặc readiness là sản phẩm PASS.

## Đã kiểm và bước thực thi sau chuẩn bị

[Dataset preview](evidence/sprint8-quan-api-audit-nfr01-20261125/dataset-preview.json), [smoke nạp DB mới +16profile](evidence/sprint8-quan-api-audit-nfr01-20261125/preparation-smoke.json). DB smoke và SUT đã dừng, storage giữ nguyên; fixture smoke đã đánh dấu consumed, không dùng làm baseline. Controls chỉ gọi server synthetic loopback, chứng minh500overlap và fail-closed, không đo sản phẩm.

Khi có host: qualification tài nguyên trước → fresh schema/profile/replica → freeze metadata/reset evidence → run từng profile → aggregate57report → peer resource/coverage và raw metrics → chọn endpoint chậm để điều tra query/pool/CPU bằng số đo → sửa qua PR và đo lại phần ảnh hưởng trên baseline mới. Đây tách riêng NFR-05: không dùng3cặp100/1000VU hoặc ngưỡng degradation<20% của #46 để chứng minh NFR-01.
