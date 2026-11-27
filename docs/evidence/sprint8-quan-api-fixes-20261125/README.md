# Validation sau sửa API — 25/11/2026

Refs #49. [Bảng sửa sai khác](../../sprint8-api-fixes-20261125.md), [checklist môi trường](../../sprint8-nfr01-environment-checklist-20261125.md).

- `backend-regression.json` và `backend-regression.txt`: toàn bộ Backend **415/415 PASS**, zero fail/skip, line coverage **95,49%**. Có 37 test mới (4 nhóm + 33 subtest) cho phân trang/error envelope. Dùng PostgreSQL 14 test mới riêng và Node 24.19 trên Mac; đây là regression kỹ thuật, không phải benchmark Linux/Node 22 hay acceptance nghiệp vụ độc lập.
- Log công khai chỉ bỏ whitespace cuối dòng/cuối file để hợp quy tắc Git; JSON lưu hash raw/private và public. Source trong JSON là HEAD trước commit sửa, kèm runtime hashes và `runtimeDirty=true`; code được kiểm chính là hai file sửa trong PR, không nhận là source sạch cũ. CI của PR xác minh commit được push trên Node 22/Linux.
- `backend-regression-runner.cjs`: helper tái hiện, dùng đường dẫn/container mới riêng và config private; không chứa credential thật. Lần đã chạy giữ container/storage, dừng container `edutrack-s8-api-fixes-20261125`. Không chạy lại nguyên helper lên output/thư mục đã tồn tại.
- `document-check.json`: parse YAML OpenAPI và sample SRS, kiểm internal references và các thay đổi contract trong phạm vi. Đây là kiểm YAML/ref/contract được liệt kê, không thay thế một OpenAPI validator đầy đủ.
- `manifest.json`: hashes/size của code sửa, docs mới, workflow và evidence sau sửa; không sửa manifest/evidence audit cũ.

Gói audit/preparation cũ được lưu nguyên tại commit `b400044`; kết quả router trước sửa vẫn chỉ mô tả source `b521e7f`. Controls synthetic 6/6 và smoke 17/17 là bằng chứng chuẩn bị trước đó, không được đổi nguồn thành regression mới của head PR. CI bổ sung chạy controls synthetic trên head.

**NFR-01 NOT_RUN / NOT_EVALUATED**; chưa có P95 sản phẩm, không đổi pool/index/migrations. API-01 còn hai endpoint cần quyết định và chưa có host được qualification. Không đóng #49; không thay campaign 1.000 VU/NFR-05 của #46.
