## 1. Linked Issue

Related to #40. Coordinates with #138 and Backend #139; does not close #40 before integrated QA/official expected comparison.

## 2. Description of Changes

Nâng cấp ba bảng Analytics đã có từ 001 bằng một migration 006 cuối, giữ nguyên 001–005 và lịch sử. Thay file 006 nháp trong #139 bằng file này khi tích hợp; không giữ hai migration cùng số.

- Cho metric_value NULL, mở precision NUMERIC(20,2), thêm capture timestamp chỉ cho insert mới; legacy capture/counter chưa biết giữ NULL.
- Unique snapshot course/metric/period, CHECK period và counter 0..1e9 theo API; kiểm schema/index/constraint/FK trước DDL, fail atomic thay vì xóa trùng/backfill giả.
- Thêm preflight READ ONLY dùng cùng validation của migration và kiểm quyền hiệu lực/membership, kể cả NOINHERIT. Migration không tự GRANT quyền hoặc thay role/password.
- Template quyền owner-review tách riêng, technical fixtures riêng và credentials-file ngoài repository; rerun giữ passwords/progress/attempts, manifest không chứa secrets.
- 19 integration tests cho preservation 16 bảng, fresh/upgrade/rerun/rollback, mismatch/concurrency, grants và fixture idempotency; runbook/bằng chứng đầy đủ.

### Điểm cần review trước rollout

Backend #139 dùng SELECT FOR SHARE trên courses. Operator chỉ SELECT nguồn sẽ lỗi; template đề xuất UPDATE(id) cho operator tin cậy, cũng cho phép thay id ngoài service. Cần Quân review tradeoff hoặc thống nhất thay cơ chế khóa. Không tự cấp quyền rộng trên Neon.

Snapshot theo contract #139: current-state lúc capture, frozen sau lần thành công đầu, ngày Asia/Ho_Chi_Minh/local TIMESTAMP, không upsert kỳ cũ. Audit chỉ success delete course/publish transitions theo Backend; giữ actor FK RESTRICT và resource không FK course.

## 3. Type of Change

- [x] New feature
- [x] Documentation update
- [ ] Breaking change

## 4. Verification & Evidence Checklist

Cập nhật sau khi tái hiện lỗi xác thực CI: đã sửa test role để dùng password riêng và kiểm lại trên Node 22/PostgreSQL 14 SCRAM. **PR #140 độc lập: 227 PASS / 0 FAIL / 0 SKIP, coverage 92.20%; constraints/lint/build đạt.** [Chi tiết và log](https://github.com/edutrack-lms/edutrack-lms/tree/feature/DB-AUDIT-01-sprint6-schema/docs/evidence/sprint6-tu-db-20261029/ci-auth-fix). Chờ GitHub CI chạy lại; 237 bên dưới thuộc composition riêng với Backend #139.

- [x] Kiểm thử DB mới: 19 ca, gồm rollback và quyền role hạn chế.
- [x] Backend kết hợp #139 f09ac19 + DB implementation 2c6f79b: **237 pass / 0 fail / 0 skip**; coverage dòng **93.75%**.
- [x] Probe ứng dụng bằng role runtime/operator hạn chế: **22/22 PASS**; actual login, metrics ba fixture, concurrent capture, Watch retry/MAX, audit failure rollback và bảo vệ dữ liệu frozen.
- [x] Evidence đã rà secrets: [verification](https://github.com/edutrack-lms/edutrack-lms/blob/feature/DB-AUDIT-01-sprint6-schema/docs/evidence/sprint6-tu-db-20261029/verification.json), [test log](https://github.com/edutrack-lms/edutrack-lms/blob/feature/DB-AUDIT-01-sprint6-schema/docs/evidence/sprint6-tu-db-20261029/backend-coverage.txt), [roles](https://github.com/edutrack-lms/edutrack-lms/blob/feature/DB-AUDIT-01-sprint6-schema/docs/evidence/sprint6-tu-db-20261029/roles-preflight.json), [fixture IDs](https://github.com/edutrack-lms/edutrack-lms/blob/feature/DB-AUDIT-01-sprint6-schema/docs/evidence/sprint6-tu-db-20261029/fixture-manifest-initial.json), [22 checks](https://github.com/edutrack-lms/edutrack-lms/blob/feature/DB-AUDIT-01-sprint6-schema/docs/evidence/sprint6-tu-db-20261029/restricted-role-integration.json).
- [x] [Runbook](https://github.com/edutrack-lms/edutrack-lms/blob/feature/DB-AUDIT-01-sprint6-schema/docs/sprint6-db-audit-runbook.md) có preflight, quyền, rollback failure, fixture và hướng tích hợp.
- [ ] GitHub Actions của PR này — chờ run thực tế.
- [ ] Ba bộ expected chính thức của Linh #42 và đối chiếu QA độc lập.
- [ ] Quyền/schema và rollout Neon sau review; chưa có thay đổi lên Neon chung.
- [ ] Browser/CDN/tracker QA trên SHA tích hợp; không lấy kiểm thử DB làm nghiệm thu browser.

Tất cả kết quả trên là AI chạy trong workspace của phiên làm việc, PostgreSQL 14 riêng và Node 24.19.0; không phải kết quả trên máy Windows của Tú, GitHub CI hoặc Neon. Technical fixture dùng counter tổng hợp, không thay bộ dữ liệu M5. Probe đã làm benchmark Watch Time đổi từ 40 sang 70; snapshot cũ vẫn 40 đúng frozen rule, nhãn kỳ kế tiếp ghi 70 — không phải job lịch ngày đó đã triển khai.

AI hỗ trợ đối chiếu contract, viết code/test/runbook và chạy local validation. Tú cần đọc/review bàn giao; không claim tự chạy trên máy cá nhân. Không seed/reset hoặc chụp lại baseline Sprint 5.

## 5. Peer Review Request

Nhờ Quân review final migration và quyền khóa course, đồng bộ đúng một 006 với #139. Tài đối chiếu role/DB và CI trên SHA tích hợp; Linh bàn giao expected chính thức để chốt nghiệm thu #40.
