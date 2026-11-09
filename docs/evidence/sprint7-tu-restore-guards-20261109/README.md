# Tú — sửa checker theo review PR150, 09/11/2026

Hai guard Quân yêu cầu đã được sửa trong [checker](../../../scripts/sprint7-verify-local-restore.cjs):

1. **Không so DB với chính nó:** giải mã tên DB từ URI, chặn nguồn bằng DB đích cố định trước khi kết nối; kiểm `current_database()` thực tế trên cả hai kết nối trước khi so dữ liệu. URI có query override bị từ chối để node-postgres không âm thầm đổi host/options.
2. **Không fallback schema sang public:** kiểm namespace có tồn tại và `current_schema()` đúng schema chỉ định trên từng connection, trong transaction read-only. Catalog dùng schema parameter rõ ràng; mọi SELECT dữ liệu dùng tên đầy đủ `schema.table`.

CLI chỉ in error code được phép, không raw driver message/connection/password. Source/target private input vẫn ngoài Git, mode0600. Đây là checker local đọc dữ liệu, không tự restore hoặc reset DB.

## Kiểm delta đã thực hiện

| Kiểm | Actual | Evidence |
| --- | --- | --- |
| Unit regression, Node22.23.4 |11/11 PASS,0 skip | [unit-tests.tap](unit-tests.tap) |
| PostgreSQL14.24 riêng, đúng fixture mới |8/8 đạt:1 positive,7 expected rejection | [integration.json](integration.json) |
| Chạy baseline adacf73 và bản sửa trên cùng fixture |4 false match của baseline được tái hiện; bản sửa đều từ chối | [before-after.json](before-after.json) |
| Checker mới đọc lại bản restore D0 có sẵn |16 bảng khớp; khác DB và đúng schema hai bên được xác nhận | [existing-restore-recheck.json](existing-restore-recheck.json) |

Negative cases có nguồn trùng DB đích cả tên thường/URI escaped, thiếu schema nguồn/đích/cả hai khi **public có bảng và dữ liệu giống nhau**, host override và dữ liệu khác nhau sau khi qua guard. Unit còn kiểm schema tồn tại nhưng không có USAGE gây fallback, DB trả về sai tên, transaction writable và inventory rỗng. So sánh positive bảo đảm checker không đơn giản từ chối mọi trường hợp.

Không chạy lại toàn bộ evidence D0/S6. Lượt16 bảng chỉ kiểm lại checker read-only, không restore/reseed dữ liệu cũ. Fixture âm tính dùng container mới riêng `edutrack-s7-tu-checker-guards-20261109`, không chạm Neon/shared DB. Các container test được dừng sau kiểm; không tự merge PR hoặc đóng issue.

## Tái hiện và CI

Unit tests nằm trong `backend/tests/*.test.js`, nên bộ Backend hiện có sẽ tự nhận trên CI; **không sửa workflow chung**. Lượt local:

```sh
node --test backend/tests/local-restore-checker.test.js
```

Integration chạy có chủ đích, cần container PG riêng mới và private JSON mode0600 dưới `/tmp/edutrack-s7-tu-private/`, gồm `container` đúng tên trên và `databaseUrl` loopback trỏ DB nguồn `edutrack_s7_checker_test`. Container/port binding được xác nhận trước khi tạo fixture; DB đích `edutrack_s7_restore_test` phải chưa tồn tại. Không dùng DATABASE_URL môi trường hoặc reset DB sẵn có:

```sh
node tests/sprint7/restore-checker.integration.cjs /tmp/edutrack-s7-tu-private/checker-integration.json
```

Dependencies pg từ backend lockfile; nếu dùng cache riêng đặt `S7_BACKEND_DIR=/absolute/backend`. Exact checker/runner SHA256 và phiên bản nằm trong integration report. GitHub CI của head mới **chưa được xác nhận tại thời điểm ghi local evidence**. #45/#46/#50 vẫn chưa nghiệm thu đủ; đây là sửa checker phục vụ #150, không phải finding lỗi sản phẩm Analytics.
