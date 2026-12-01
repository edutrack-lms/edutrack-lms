# Candidate QA của Quân — 01/12/2026

Refs #47 #48 #49. Kết quả dưới đây gắn với candidate **94b3f4127e9e34a51236275013eb861c8b98e12f** của PR #176; không phải kết luận toàn Sprint 7/8 PASS.

## Quyết định và kiểm tra bổ sung sau phản hồi của Quân

[Phiếu target](../../sprint8-quan-target-decisions-20261201.md): backup chỉ trên Mac, RPO đúng frozen dataset, RTO mục tiêu15phút; giữ nguyên NFR-01 và trạng thái chưa đạt. [Warm recovery](mac-recovery/README.md) khớp16bảng/catalog/owner/ACL/preflight/gateway, quan sát19,4015giây; có lỗi metadata pointer sau verification, được ghi và sửa riêng, không replay. #50/#51 vẫn cần peer/gate riêng.

[Capacity4CPU](nfr01/login-cpu4-single-wave/README.md): chỉ tăng hạnSUT từ2→4CPU, giữ source/bcrypt12/pool/threadpool; 478HTTP200/22timeout30s, P95~29,77giây,0/500dưới500ms. Không đạtNFR-01; không cộng probe vào4/57campaignreports. PR#175 đã được Approve tại8a417d1, raw0c93 và oracle07ef không đổi; Q09 không chạy lại.

## Delta mới nhất — source dbf078e

Linh đã khôi phục frozen oracle đúng hash `07ef9242...`, tách raw sang `docs/sprint7-supplementary-ground-truth.md` tại **dbf078e01606421199c018584f4fd200ca611c26**, SHA-256 **0c93b68732d860fd9101052a5a65015a4085b0f7e34f7d396b12589c8ed3ceae**. File mới đồng thời chốt module/options/enrollment/submission IDs, yêu cầu chọn sai OptionB và progress video90%/90%/50%, khác các technical defaults của nguồn703faaf.

Vì input đổi, Quân chỉ replay lại ba ca bị ảnh hưởng trên hai schema mới: **[44/44 assertions, 6 HTTP, 0 fail](q09-dbf078e/report.json)**, gồm thêm đúng endpoint `/analytics/quizzes` (submittedStudents2, averageScore60, passRate50). Giữ application94b3f412, hai clock14Z/12Z, không chạy lại accepted A/B/C/D hoặc bốn baseline NFR-01. [Raw](q09-dbf078e/raw.json), [expected](q09-dbf078e/expected.json), [captures](q09-dbf078e/captures.json), [transcription cần Linh peer](q09-dbf078e/transcription.json); bảng snapshot chứng minh fields/IDs được nạp đúng, grading chưa có score/answers trước POST và risk GET không đổi16bảng. Nguồn703faaf/40assertions bên dưới là lịch sử, không đổi nhãn sang dbf078e.

Tái tạo lượt mới dùng runner/config mẫu tại `q09-dbf078e/`, Git blob producer `dbf078e:docs/sprint7-supplementary-ground-truth.md` và hash0c93...; tên file mount trong private directory vẫn là `producer-ground-truth.md`. Các lựa chọn vận hành chưa được producer nêu vẫn ghi rõ trong transcription; trạng thái tiếp tục **PENDING_TRANSCRIPTION_PEER**, không tự nhận full Sprint PASS.

## CI và Compose

- [CI binding](pr176-ci-binding.json): cả 4 job xanh. Event head `94b3f412...`; log của từng job xác nhận checkout thực `4d38f3145b3a28ee6bfe31c10de3aa707c101d7a`, ref `pull/176/merge`. Không gán số test local cho CI.
- [Gateway smoke](candidate-api-smoke.json): Node22.23.5/Linux, **7/7 nhóm, 15 HTTP requests** qua Nginx ở `http://127.0.0.1:5173`; thêm health/SPA và Range media. Đây là smoke API, không phải browser/E2E hoặc benchmark.
- [DB verification](candidate-verification.json): 16 bảng, roles và grants không đổi; before/after bao trùm toàn bộ smoke. Frontend Docker layer được tái sử dụng từ cache, không ghi thành lượt 82 tests/build mới.
- [Archive binding](candidate-archive.json), [image/source binding](q09-image-source-binding.json): 44 file runtime/manifest trong image khớp clean archive candidate. Xác minh hash sau replay, không tạo lượt chạy mới.

## Q09 — raw COV-04/11/12 mới của Linh

[Report](q09/report.json): **40/40 assertions, 5 HTTP requests, 0 fail**, Node22.23.5/Linux arm64 + PostgreSQL14.24. Trạng thái **CANDIDATE_REPLAY_PASS_PENDING_TRANSCRIPTION_PEER**.

Nguồn producer: PR #175, commit `703faaf416ca90b9243330600ef496c876d5e530`, Git blob `docs/sprint7-ground-truth.md`, SHA-256 `62567114829658a355b18ccf890d9473681da285a60642bbd2a0502f99e8fab0`, mục 3.1.1 và 7.1/7.2. Việc PR #175 đang cần tách delta khỏi tài liệu oracle pin hash là gate riêng; không sửa hash guard hoặc ledger accepted để làm CI xanh.

| Ca | Phép thực hiện | Đối chiếu |
| --- | --- | --- |
| COV-04 | Nạp 23 câu/46 options với UUID và weights của Linh, hai submission **in_progress**, chưa có score/answers/progress; gọi POST submit thật | 11.999/20.000 điểm hiển thị 60 nhưng passed/completed=false; 12.000/20.000 hiển thị 60, passed/completed=true; SQL earned points; passRate 50%; histogram [0,0,0,2,0] |
| COV-11 | Hai học viên cũ, video updated_at đúng asOf−7d và sớm hơn 1 giây; stored best score 80 | ON_TRACK và MODERATE_RISK/inactive; cùng hiển thị daysInactive=7; giữ timestamp sáu chữ số |
| COV-12 | Activity tương lai một ngày, stored best score 40 | daysInactive=0, không inactive, vẫn MODERATE_RISK vì low score |

- [Raw](q09/raw.json), [expected](q09/expected.json), [HTTP captures](q09/captures.json), [assertions](q09/assertions.json), [transcription](q09/transcription.json).
- Hai schema mới độc lập, analytics clock COV-04 `2026-11-18T14:00:00.000Z`, COV-11/12 `2026-11-18T12:00:00.000Z`. Grading dùng clock_timestamp() thực của DB cho ngày nộp; không giả ngày nộp thành 18/11.
- COV-04 là grading thật; COV-11/12 dùng score đã submitted như input của Linh để kiểm risk, không nhận thành lượt grading mới.
- [Time before](q09/time-before.json)/[after](q09/time-after.json): toàn bộ 16 bảng không đổi sau GET, runtime SELECT-only, không membership/superuser/createdb/createrole/inherit. [Grading grants](q09/grading-db-public.json) có quyền ghi giới hạn để POST submit và quyền UPDATE(id) cho row locks; không mô tả nó là role chỉ đọc.
- Các UUID module/option phụ, trạng thái published/active, maxAttempts=2, fields progress mặc định, alias/name và timestamp submission của risk là **lựa chọn kỹ thuật của Quân cần Linh peer**, liệt kê đầy đủ trong transcription. Không chốt các metrics tiến độ mà nguồn không đưa expected.
- Hai attempt đầu dừng trước HTTP do script snapshot giả định bảng nào cũng có cột id; `answer_options` dùng khóa ghép. Giữ report/assertions tại `q09/attempt01-setup-failure/`, `attempt02-setup-failure/`. Sửa ORDER BY JSON row trong runner, không đổi raw/expected hoặc code sản phẩm; attempt thứ ba mới là 40/40.
- Accepted A/B/C/D, clocks/hash và 298 API/DB assertions + 28 SQL cũ được giữ nguyên, không chạy lại hoặc đổi nhãn.

## Tái tạo Q09

`q09/replay.cjs` là đúng bytes runner của lượt thứ ba. Nó cố định bố trí path **trong container** `/app` và `/run/task`, không chứa credential. Không dùng DB chung.

1. Checkout/archive candidate `94b3f412...`, dùng image Backend Node22 tương ứng. Mount migrations của cùng checkout read-only tại `/app/migrations` (image Backend hiện không mang thư mục migrations).
2. Tạo thư mục private 0700 ngoài repo. Lấy **Git blob** producer bằng `git show 703faaf416ca90b9243330600ef496c876d5e530:docs/sprint7-ground-truth.md`, ghi file `producer-ground-truth.md`, mode0600; kiểm SHA-256 ở trên.
3. Dùng [config mẫu](q09/config.example.json), mode0600, điền URI **DB test mới/riêng loopback PostgreSQL14**. Không commit/share config thật. Giữ `transcriptionAccepted=false` cho tới khi nhận peer; không đổi expected để khớp Actual.
4. Mount private directory vào `/run/task`, runner tại `/run/task/replay.cjs`; chạy `node /run/task/replay.cjs` trong Node22 container cùng network namespace với DB test để URI vẫn là 127.0.0.1. UID phải đọc/ghi được thư mục private. Output `result/` phải chưa tồn tại.
5. Giữ schemas/roles sau run cho peer. Runner không drop/reset schema cũ. Raw/expected/output manifest giúp kiểm source; nghiệm thu còn cần Linh xác nhận phần transcription.

## Các gate còn mở

[Baseline NFR-01 theo endpoint](nfr01/README.md): bốn profile, 40.000 request đo, P95 202,49–316,99ms, 0 lỗi; metrics đạt tại lượt này, còn53/57 report và environment/baseline/coverage peer. Đây là candidate qualification, không full NFR acceptance.

[Finding500login](nfr01/login-single-wave/README.md): một wave500login có264timeout30s trên SUT2CPU; giữ bcrypt12. Không cộng probe này vào coverage4/57 hoặc dùng bốn profile đọc che finding. Cần peer và xử lý/chốt SLA rõ trước nghiệm thu #49.

Peer #176, delta #175 và transcription Q09; môi trường/phạm vi/đủ replica NFR-01; qualification và sáu lượt #46; backup/restore #50; pipeline implementation/target execution #51; báo cáo release cuối. Không dùng CI, controls hoặc smoke thay các gate này.
