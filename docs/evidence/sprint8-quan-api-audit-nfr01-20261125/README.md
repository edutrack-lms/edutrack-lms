# API audit và chuẩn bị NFR-01 — 25/11/2026

Refs #49. [Bảng đối chiếu13operation](../../sprint8-api-audit-20261125.md), [protocol500request](../../sprint8-nfr01-plan-20261125.md), [lệnh harness](../../../tests/sprint8/nfr01/README.md).

- `api-audit.json`:13operation trong SRS12.1,11có code/OpenAPI và2chưa có;9nhóm sai khác với source lines/schema/status và hướng xử lý. Source SHA/hashes được lưu.
- `router-probes-corrected.json`:10probe router thật, DB/auth stub. File `router-probes.json` là attempt đầu có matcher whitespace sai cho user lookup, giữ để trace; không dùng các status401 đó kết luận hành vi authenticated.
- `dataset-preview.json`: seed/clock/fingerprint/counts,16profile và500slots; không có token/password/raw data sản phẩm.
- `controls-release.txt`:6/6controls cuối đạt. `controls-final.txt` là snapshot5controls trước khi thêm kiểm config drift. Server synthetic xác nhận500request overlap; không phải số đo ứng dụng.
- `preparation-smoke.json`: tạo PostgreSQL mới riêng, seed đủ dataset +16profile mỗi profile một request thật:17/17kiểm đạt. Không chạy500request lên sản phẩm. SUT/DB dừng, storage giữ lại; fixture đã consumed.
- `metadata-smoke2.json`: kiểm source/pool/PG settings/index hashes sau cập nhật metadata; chỉ đọc DB. Attempt `metadata-smoke.json` thất bại khi Docker restart đổi cổng private; đã cập nhật cổng và chờ metadata ghi xong. Không đổi code ứng dụng.
- `preparation-smoke-runner.cjs`, `metadata-smoke-runner.cjs`: nguyên helper local phục vụ audit, paths đúng máy Quân. Chứa cách tạo/đọc config private, không chứa credential thật. Không chạy lại trên schema đã dùng; khi tái hiện phải dùng thư mục/container/output mới và ghi hash helper mới.
- `verification.json`: tổng hợp scope, SHA, validation, lịch sử attempt và giới hạn. `manifest.json`: hash/size các file giao.

Status NFR-01: **NOT_RUN / NOT_EVALUATED**. Chưa có P95 sản phẩm; không gọi readiness/controls/smoke thành NFR PASS. Không sửa Backend, SRS/OpenAPI, migrations, pool/index hoặc harness #46 trong lượt này. Hai tài liệu Sprint7 đang sửa từ trước và244file untracked ban đầu được giữ nguyên byte.
