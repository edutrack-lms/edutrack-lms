# Tú — map evidence SEC-01–08 và đầu vào tải, 12/11/2026

Refs #45 #46 #50 #47 #157. Đây là danh mục bằng chứng để Quân đối chiếu, không đóng issue hoặc nhận nghiệm thu toàn hệ thống.

> Sau merge #157: xem [report SEC expected/actual và trạng thái](sprint7-tu-sec-acceptance-20261112.md), [inventory raw tải chi tiết](sprint7-tu-load-raw-inventory-20261112.md). Hai kết luận SEC03/07 dưới đây được thu hẹp đúng assertion đã chạy; không thay raw evidence lịch sử.

> Follow-up mới: [SEC03/body, CORS browser local và collector/smoke](sprint7-tu-independent-completion-20261112.md) đã có actual riêng. Các hàng bên dưới mô tả evidence lịch sử126probes/headerchecks, không thay nguồn thành lượt mới.

## Nguồn phải giữ nguyên

- Lượt 126 HTTP probes/inventory/EXPLAIN trong `docs/evidence/sprint7-tu-pr157-review-20261112/api-probes.json` vẫn dùng Backend `0304f48`, runner snapshot `298620c`; không đổi nhãn sang main mới.
- Đánh số `TU-GET-001` đến `TU-GET-126` chỉ là ánh xạ vào mảng `checks` có sẵn. File [sec-probe-map.json](evidence/sprint7-tu-ci-sync-20261112/sec-probe-map.json) lưu pointer, SHA256 report nguồn và actual, không tạo probe/expected giả.
- Chia 126 record thành 24 auth, 43 role/access (gồm 9 course-isolation) và 59 validation; nhóm isolation là tập con, không cộng hai lần.
- Main bàn giao `d5af764dcf32aa96a1b00d77876be1e41d956d12` được chuẩn bị merge vào nhánh Tú, chưa commit tại lúc kiểm local. Kết quả kiểm trên bản tích hợp được ghi riêng, không thay các lượt cũ.

## SEC-01–08

| SEC | Actual đã có | Nguồn | Thiếu/ngoài phạm vi |
|---|---|---|---|
|01 JWT|24 ca guest/token hỏng/hết hạn trên cả 4 GET với flag on/off đều 401; token/auth regression đạt|map `groups.jwt`; Backend token/auth suites|Chưa nghiệm thu cấu hình/credential trên target triển khai|
|02 RBAC|Owner/admin đúng quyền; student/instructor khác bị chặn; auth/ownership không bị flag503 che|map `groups.roles`; targeted Analytics/Risk|Cần peer review và kết luận trên revision phát hành cuối; không lấy việc ẩn nút UI làm bằng chứng quyền|
|03 object-level|9 request luân phiên actor/course kiểm status, safe DTO và no-store; regression progress/submission ownership|map `groups.isolation`; Backend và E2E hiện hữu|Chưa assert body.courseId/learner membership nên chưa chứng minh advanced response không lẫn dữ liệu; cache/CDN chưa kiểm; official S7 data acceptance còn chờ Linh|
|04 instructor ownership|Instructor chéo course bị403; course mutation/ownership regression và audit boundary được kiểm|map role cases; course routes/analytics foundation suites|Các capability/route mới ngoài contract không được suy thành đã hỗ trợ|
|05 password/secrets|Bcrypt/auth regression; DTO không trả trường cấm; negative tests nested camelCase/snake_case; CLI che lỗi private|126 report; `sprint7-tu-probe-validation.test.js`, auth/password suites|Không nhận là audit mọi log/history hay secrets trên production; private fixtures/tokens không vào Git|
|06 validation/SQL|59 ca UUID/query sai, lặp/nested/array/unknown và injection-like input trả400; SQL nguồn parameterized; guard CLI từ chối URI override|map `groups.validation`; local-test-url tests; source review|Không tuyên bố chứng minh chống mọi dạng injection; không sửa dữ liệu để qua test|
|07 CORS/CSRF|Hai OPTIONS/header checks local: ACAO khớp localhost5173, không khớp origin khác; app dùng Bearer|`docs/evidence/sprint7-tu-resume-20261111/cors.json`, source không đổi|Chưa chạy browser fetch thực; browserReadable suy từ header. Domain target chưa được chỉ định; cookie-based session chưa phải cơ chế hiện tại, không nhận CSRF của cookie đã được kiểm|
|08 audit|Regression actual publish/unpublish/delete, actor, denied/no-op và rollback khi audit lỗi đạt|`analytics-official-datasets.integration.test.js` case `successful publish/unpublish/delete have JWT audit; denied, no-op and forced failures roll back`; foundation suite bổ sung|Giữ giới hạn S6; chưa có route role-change/grading-policy thì không nhận đã audit các action đó; target smoke pending|

Bốn GET còn có inventory toàn16bảng count/hash trước/sau khớp và actual READ ONLY REPEATABLE READ/SELECT-only role ở targeted suite. Đây là evidence kỹ thuật, không phải toàn bộ #45 đã PASS/đủ điều kiện đóng.

## Danh sách tải đã tìm thấy và còn thiếu

| Hạng mục | Đã tìm thấy ở đâu | Trạng thái |
|---|---|---|
|Dataset/seeder/workload/comparator|`tests/sprint7/load/`, PR149 `cea9fa4`|FOUND; prepared harness, không phải raw full run|
|Dataset fingerprint/counters và core smoke mới|evidence Tú11/11; private fixture trong workspace QA|FOUND; đã mutated, không dùng baseline sạch|
|S6 source EXPLAIN|`docs/evidence/sprint7-tu-d0/s6-source-explain.json`|FOUND; chỉ nguồn S6|
|S7 bốn query plans|report126probes nêu trên|FOUND; mẫu đơn lẻ, không phải P95/load|
|Finding số liệu NFR05|Review PR154/155 và comment của Quân|FOUND; workload144.33%,Risk64.83%; không thay raw metrics|
|Sáu summary/raw run100/1000|Chưa tìm thấy trong checkout, `/workspace/work`, `/tmp` hoặc link trong discussion PR149/150/154/155/157, issue45/46 đã kiểm|NOT_FOUND_IN_CHECKED_LOCATIONS|
|Monitoring generator/SUT/DB và duy trì VU theo thời gian|Chưa có file/link nguồn tương ứng|MISSING|
|Cấu hình/version/hardware/pool/index của từng run cũ|Chưa có envelope đủ để so sáu run|MISSING|
|Dấu vết reset và invariant trước/sau từng run|Chưa có đủ source cho sáu run|MISSING|

Không tìm thấy ở các vị trí trên không chứng minh file bị mất hoặc không tồn tại trên máy/phiên khác. Chưa gọi comparator với dữ liệu giả hoặc tái tạo số liệu để thay raw cũ.

Nhờ Quân/Tú đối chiếu nơi lưu private của **cả ba cặp**: raw summary100/1000, run envelope, monitoring time series, cấu hình/hash script/config/index và reset/fingerprint/invariant evidence. Chỉ gửi đường dẫn private/metadata không nhạy cảm; không đăng credential/token/dump lên nhóm.

Chưa chọn pool/index làm nguyên nhân duy nhất. Chưa migration007, chưa chạy full-load mới. #50 giữ ROLLOUT_PENDING; target/quyền/backup-retention/RPO/RTO/approval vẫn thiếu. Không thao tác Neon.
