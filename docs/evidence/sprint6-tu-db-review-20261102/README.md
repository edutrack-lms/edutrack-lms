# Tú — kiểm độc lập DB/quyền #139, ngày 02/11/2026

Reviewed SHA: `01a3c63f35b0c4ca36d8214911a712592a663925`.
Main đã nhận: `ce7c895ce19372972ec788378278a04435bf41bb`.
Refs #139, #40, #142, #42. Policy được Quân chốt: FOR SHARE + operator nội bộ riêng có UPDATE(id), chấp nhận đây là quyền sửa course ID thật khi FK không chặn.

Bàn giao tiếp theo: [output checker cho QA, nội dung review và điều kiện rollout](handoff-and-rollout.md). Phần kiểm DB local đã hoàn tất; môi trường Neon vẫn PENDING vì chưa chốt target/role/bước áp dụng, không phải policy UPDATE(id) còn chờ quyết định.

## Kết quả thực thi local mới

| Phạm vi | Kết quả |
| --- | --- |
| Backend trên đúng source head | 245 PASS / 0 FAIL / 0 SKIP |
| Coverage Backend dòng / nhánh / hàm | 93.75% / 90.65% / 97.24% |
| Probe riêng bằng LOGIN runtime/operator | 40/40 checks PASS, tách khỏi số test Backend |
| Migration 001–006 so với bản #142 | Khớp byte; một bản 006 duy nhất |
| Preflight trước/sau 006 trên schema public test | PASS, schema-only; permissionsChecked=false |
| Preflight có hai role trên schema probe riêng | PASS, permissionsChecked=true, read_only=on |
| Production code thay đổi trong lượt review | Không |

Node 22.23.4, PostgreSQL 14.24/SCRAM, container riêng bind loopback. Cả sáu DATABASE_URL/test URL được override vào DB local trước import cấu hình; CI=false. Backend dependencies dùng bản đã cài với package-lock khớp, không thay dependencies. Đây là AI thực thi trong workspace cloud, không nhận là Tú tự chạy trên máy Windows hoặc là GitHub CI.

## Role và kiểm quyền

- `s6_tu_f5920e6428684af1a041e633ab5aa90c_r` — runtime
- `s6_tu_f5920e6428684af1a041e633ab5aa90c_o` — snapshot

Các role là tài khoản test tạm, password riêng, LOGIN, không superuser/createdb/createrole/bypassrls, không owner. Đã dọn sau probe; không phải tên role/ID dùng trên Neon. Owner chỉ dựng fixture, cấp quyền test, quan sát khóa, xác minh và cleanup. Runtime dùng CRUD trên 13 bảng nghiệp vụ làm baseline kỹ thuật; quyền Sprint 6 lấy từ template. Không lấy baseline này làm xác nhận quyền runtime trên môi trường chung.

- Runtime: /health, đăng nhập thật bốn account fixture, đọc sáu metrics, start/sample Watch Session, retry/out-of-order MAX; không làm đổi Progress. Audit insert qua API delete, audit lỗi rollback mutation; audit delete thành công giữ actor/resource sau course delete. UPDATE/DELETE/TRUNCATE Audit bị từ chối.
- Operator: CLI capture create/retry; ba capture đồng thời chỉ tạo một batch sáu metrics cho mỗi fixture. UPDATE title và UPDATE/DELETE/TRUNCATE Snapshot bị từ chối. UPDATE(id) thực thi sửa một course chưa có FK, chứng minh quyền ghi đã được chấp nhận là thật.
- Baseline quyền đúng phải PASS. Các ca cố ý cấp UPDATE(action), UPDATE(metric_value), UPDATE(title) qua direct/PUBLIC/inherited/NOINHERIT được chứng minh UPDATE thực thi được (rồi rollback); preflight phải FAIL. Thu hồi quyền sai thì baseline PASS lại. Whole-table UPDATE courses cũng làm checker FAIL.
- Bộ Backend còn duyệt mọi cột được bảo vệ và nested NOINHERIT, gồm test preservation/upgrade/rerun/idempotency/rollback schema. Xem các test DB trong log đầy đủ.

## Capture–delete bằng role thực

Cả hai thứ tự được chạy bằng operator capture và runtime delete (không dùng DB owner cho deletion), quan sát blocker thật bằng pg_blocking_pids:

1. Capture khóa trước: runtime delete chờ; capture commit đủ sáu rows; delete tiếp tục, Snapshot cascade, Audit course.deleted còn đúng actor/resource.
2. Delete khóa trước: operator capture chờ; delete commit; capture trả NOT_FOUND, không để Snapshot dở dang; Audit vẫn còn.

## Dữ liệu và frozen snapshot

Ba technical fixture có headline khớp nguồn API/Snapshot. Synthetic Watch counters từ 40 tăng thành 70 qua request sample; vị trí Progress không đổi; snapshot kỳ cũ giữ nguyên ID/value/created_at, kỳ nhãn mới nhận 70. Probe chủ động điều chỉnh tracking_started_at để thử counter API; không phải bằng chứng watching thực từ browser. Ngày capture là nhãn kỳ test, không chứng minh scheduler hoặc phục dựng lịch sử. Technical fixture không thay ba bộ expected chính thức của Linh.

## Tệp và cách chạy lại

- [verification.json](verification.json): nguồn, môi trường, hash và giới hạn.
- [backend-coverage.txt](backend-coverage.txt): log 245 tests, gồm các DB tests và ba operator/race tests trên head mới.
- [restricted-roles-probe.json](restricted-roles-probe.json): 40 checks, tên role local, safe fixture IDs và kết quả chi tiết.
- [restricted-roles-probe.txt](restricted-roles-probe.txt): tóm tắt probe.
- [run-independent-probe.cjs](run-independent-probe.cjs): probe tái lập; yêu cầu Node 22, dependencies của head đúng, owner của DB local dùng riêng. ANALYTICS_TEST_DATABASE_URL phải là loopback; biến kết nối nạp riêng, không viết vào repo/lệnh/log. Probe tự tạo rồi dọn schema và roles.
- [preflight-before-006.txt](preflight-before-006.txt), [preflight-after-006.txt](preflight-after-006.txt), [constraints.txt](constraints.txt): schema public test. Hai report đầu permissionsChecked=false được ghi đúng phạm vi; role-aware report ở probe JSON.

Sau khi checkout đúng head, npm ci cho backend và chuẩn bị DB local riêng có quyền tạo schema/role, nạp private environment theo tài liệu Backend. Ví dụ (không ghi giá trị credentials):

```bash
npm --prefix backend run coverage
EDUTRACK_REVIEW_ROOT="$PWD" EDUTRACK_REVIEW_OUT=/DUONG_DAN_RIENG/report node /DUONG_DAN/probe-tu-s6-roles-20261102.cjs
```

Khi chạy coverage, override đủ các test URL vào DB test, áp 001–006 theo hướng dẫn trước; không dùng auto-test ghi dữ liệu trên Neon chung. Chạy probe riêng sau coverage để tránh fault-injection PUBLIC ảnh hưởng tiến trình test khác trong cùng DB.

## Kết luận và PENDING

Chưa phát hiện blocker trong phạm vi DB/schema/quyền đã review trên head này. Kết quả local tách với CI 41231486090 do Quân bàn giao (merge ref d24f272...); lượt này không chạy Frontend 54/54 hay Playwright 115 và không mượn các số đó thành kết quả của Tú.

Còn pending expected #42, QA cross-layer độc lập, browser/video tracking thực và việc xác minh/rollout môi trường chung theo bước vận hành riêng. Không thay migration/grant/seed lên Neon, không reset/snapshot lại Sprint 5, không đóng #40, không tự Approve/merge #139. Việc phát hành evidence tách khỏi lượt validation: chỉ commit/push sau khi Tú xác nhận, dùng danh tính GitHub cá nhân của Tú.
