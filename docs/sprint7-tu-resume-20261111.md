# Tú — tiếp tục QA Sprint 7 ngày 11/11/2026

Refs #45 #46 #50 #47. Codex hỗ trợ Tú thực thi; không ghi lượt này thành người khác chạy thủ công. Chưa commit/push, chưa thay Backend Quân/UI An, chưa rollout hoặc chạm Neon.

## Nguồn và môi trường

- Checkout `work` tại `0593f0cc1b183e3f4597069e292671967cfef7dc`, các thay đổi công cụ/evidence còn chưa commit.
- Product Backend `0304f480429265034afaf2c07895f4eab33717dd`; snapshot runner `298620c1568baa685b02550ac8a794923be7d363`. Xuất archive vào vùng QA ngoài checkout, không worktree/checkout/merge. Năm file product chính đã đối chiếu hash với product SHA; migrations giữ nguyên snapshot, không sửa001–006.
- Node22.23.4, PG14.24; container mới `edutrack-s7-tu-resume`, loopback5547, DB `edutrack_s7_tu_resume_test`, schema synthetic `s7_tu_resume`. API QA loopback3007; website cũ3000/5173 giữ nguyên. Container QA giới hạn1CPU/2GiB; cgroup phiên2CPU/8GiB. Không đủ cơ sở nhận đây là bố trí full-load đã được xác nhận.
- Fixture từ PR149: seed `tu-resume-20261111`, asOf `2026-11-11T00:00:00.000Z`, 1.000 account/100course/4.500enrollment/9.000submission/18.000watch. Đây là dữ liệu kỹ thuật, không phải official expected của Linh. Supplemental probes thêm một admin synthetic trước inventory; core smoke sau đó ghi progress/watch. Fixture đã mutated, tuyệt đối không dùng làm baseline full-load sạch.

## Kết quả actual

| Phần | Expected | Actual | Trạng thái |
|---|---|---|---|
| Guard công cụ + harness unit | Từ chối URI override trước tác động; dataset/comparator giữ invariant |27/27,0fail/skip|PASS|
| Targeted Backend mới | Ba suite Analytics/read/Risk không skip |24/24|PASS|
| Regression snapshot | Không hồi quy; coverage>=60% |291/291,0fail/skip; lines94.53%|PASS|
| Supplemental HTTP | Auth/role/owner, malformed/repeated/nested query, flag precedence, no-store, safe DTO, course isolation |126/126|PASS trong phạm vi probe|
| Bốn GET không ghi nguồn | Inventory toàn schema trước/sau khớp |16 bảng count/hash không đổi|PASS|
| Preflight schema/quyền | Runtime/operator phù hợp policy hiện hữu |PASS,permissionsChecked=true|PASS local|
| CORS | Originlocalhost5173 đọc được; origin khác không được browser cho đọc |Đúng header theo policy local|PASS local, target pending|
| Core smoke | Login/MyCourses/detail/progress/watch/retry/basic Analytics |Một student/instructor đạt trên3007|PASS prerequisite, không phải load|
| Full k6/NFR05 | Sáu run hợp lệ theo contract |Không chạy trong lượt này|NOT_RUN|
| Rollout chung | Target/quyền/RPO/RTO được duyệt |Chưa có target|ROLLOUT_PENDING|

Raw evidence và hashes: [verification](evidence/sprint7-tu-resume-20261111/verification.json), [probes/inventory/plans](evidence/sprint7-tu-resume-20261111/api-probes.json), [preflight](evidence/sprint7-tu-resume-20261111/preflight.json), [Backend summary](evidence/sprint7-tu-resume-20261111/backend-summary.txt).

Một lượt core prerequisite ban đầu trỏ nhầm baseline3000, login thất bại trước mutation nghiệp vụ và bị loại khỏi kết quả. Lượt đúng port3007 đạt. Không nhận setup sai thành finding sản phẩm.

## T0 — SQL và EXPLAIN

Aggregate mới set-based, parameterized; Analytics active/completed, Risk active-only; NUMERIC trước threshold và UTC đúng theo source/test. Không sửa nguồn chấm điểm/Watch/Snapshot/Audit.

EXPLAIN ANALYZE/BUFFERS/JSON chạy trong read-only consistent read bằng runtime role, một course của fixture lớn:

| Endpoint | Execution ms |
|---|---:|
| Overview |0.755|
| Videos |1.490|
| Quizzes |3.301|
| Risk |1.821|

Catalog49index lưu cùng raw plans. Đây là mẫu query đơn lẻ/hot local, không phải P95 API hoặc chứng minh NFR05. Chưa đủ cơ sở đề xuất007; không tạo migration. Khi phân tích finding tải cần raw sáu run, monitoring, pool wait/DB execution và tài nguyên generator, không suy nguyên nhân từ bốn mẫu này.

## T1 — map SEC01–08, giữ giới hạn

- SEC01: supplemental guest/malformed/expired trên cả4GET; regression token/auth. PASS kỹ thuật.
- SEC02/04: owner/admin200,student/other403; flagoff vẫn chặn trái quyền trước503. Regression course ownership. PASS kỹ thuật.
- SEC03: luân phiên course/actor, no-store, safe DTO; regression object access. PASS trong fixture; chưa thay nghiệm thu tích hợp cuối.
- SEC05: regression bcrypt và safe DTO; tool chỉ ghi metadata không token/password/URL. Private input nằm ngoài Git mode0600. Không nhận đây là chứng minh mọi log trên production đã được kiểm.
- SEC06: UUID,unknown/repeated/nested/array query,injection-like input; SQL mới bind parameters. PASS kỹ thuật. Đã sửa guard URI override riêng của tool, không gọi đó là lỗ hổng HTTP.
- SEC07: CORS local đã probe, app Bearer; deployment domain chưa chốt nên target-specific CORS/CSRF tiếp tục pending.
- SEC08: suite hiện có chạy lại trên snapshot bao gồm actual publish/unpublish/delete, audit actor/no-op/denied/rollback. Giữ giới hạn S6; không nhận role-change/grading-policy route chưa có thành được hỗ trợ.

Chưa tuyên bố đóng #45 hoặc đủ nghiệm thu SEC01–08 trên target cuối; cần peer review và map evidence vào QA tích hợp.

## T2/T3 và việc còn mở

- #46: review PR154/155 đã báo workload P95 suy giảm144.33%,Risk64.83%; chưa tiếp nhận đủ raw sáu run/monitoring trong phiên này. Giữ finding mở; chưa chỉnh pool/query sản phẩm hoặc hạ ngưỡng. Chưa cài/chạy k6 mới. Full-load chỉ sau readiness và phê duyệt riêng.
- #50: reuse PR150/checker hash `fd4bca35402c5927d2fde4f062d10a45a341272418d377c16a7a2e18bc57ee4f`; không rerun restore hoặc ghi đè DB cũ. Target/owner/runtime/operator mapping, backup retention,RPO/RTO,window và người phê duyệt còn thiếu. Local preflight không thành Neon rollout.
- Linh cung cấp official expectedS7-A/B/C/D; Quân xác nhận revision/known findings và vị trí raw load report; An cung cấp UI SHA cuối khi QA tích hợp. Không chờ UI/expected để làm auth/read-only probes kỹ thuật.

## Tái hiện và provenance

Private fixture JSON theo PR149, ngoài checkout mode0600; sử dụng DB local test mới riêng. Không trỏ lệnh sau vào app/shared DB. `<product-snapshot>` là archive Backend0304f48 + runner298620c đã đối chiếu; dependencies theo lockfile hiện có, không copy.env app.

```sh
node --test backend/tests/local-test-url.test.js tests/sprint7/load/*.test.cjs
node <product-snapshot>/scripts/sprint7-backend-check.cjs /private/qa.json --initialize-empty
node <product-snapshot>/scripts/sprint7-backend-check.cjs /private/qa.json --regression
node tests/sprint7/load/seed-local.cjs /private/input.json /private/fixture.json
node scripts/sprint7-tu-api-probes.cjs /private/fixture.json <product-snapshot> /private/new-report.json
node tests/sprint7/load/check-core.cjs /private/fixture.json http://127.0.0.1:3007
```

`--initialize-empty` chỉ lần đầu trên DB test mới; không áp lại migration trên DB có bảng. Probes thêm synthetic admin trước inventory và yêu cầu fixture mới cho lượt lặp; không tự reset fixture cũ. Report lưu source SHA và hash công cụ chưa commit để không gán kết quả cho một commit tương lai. CI mới cho thay đổi của Tú chưa chạy vì chưa push.
