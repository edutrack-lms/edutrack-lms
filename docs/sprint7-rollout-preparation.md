# Tú — chuẩn bị #50, phối hợp #51

Refs #50 #51 #40. Trạng thái D0: **chưa có target môi trường chung được xác nhận, chưa rollout Neon**. Sprint 6 đã hoàn tất code/schema/quyền; #40 đã đóng. Kế hoạch này bổ sung bước chuẩn bị, không thay [bàn giao chính thức](sprint6-rollout-handoff.md) hoặc [runbook](sprint6-db-audit-runbook.md).

## Thông tin cần Quân/owner chỉ định

| Thông tin không nhạy cảm | Hiện trạng |
| --- | --- |
| Environment, Neon project/branch hoặc host alias | Chưa xác nhận |
| Database, schema, owner thực hiện | Chưa xác nhận |
| Exact application release SHA, migration hiện tại | Chưa xác nhận target; baseline review local main1fa32e5 |
| Runtime role và snapshot operator riêng | Tên target chưa xác nhận; policy đã chốt |
| Backup operator/vị trí lưu private, retention, khả năng restore | Chưa xác nhận |
| RPO/RTO, maintenance window và người quyết định recovery | Chưa xác nhận |
| Course/test account/dữ liệu smoke và phạm vi ghi được phép | Chưa xác nhận |
| Đầu mối Backend/ứng dụng #51 | Quân phối hợp; lịch target chờ chỉ định |

Credential/URL connection chỉ bàn giao qua cấu hình private, không gửi chat/PR. Có thể chuẩn bị các mục độc lập trong khi chờ target; không tự chọn môi trường chung rồi apply.

## Trình tự vận hành khi target được chốt

1. Ghi target/release/owner và thời điểm; kiểm đúng connection/schema chỉ đọc. Owner xác nhận backup/restore và phạm vi thao tác. Kiểm phiên bản pg_dump/restore tương thích PostgreSQL target; không ép dùng14 cho target mới hơn.
2. Backup custom-format bằng credential private; bảo vệ file, checksum và lưu theo retention. Xác định schema-only có đủ hay cần full DB, extension, owner/ACL/role mapping và cấu hình app. Không sao chép role/secret tùy tiện hoặc đăng dump vào Git. Với DB riêng có thể dùng `pg_dump --format=custom --file=/private/backup.dump` và `pg_restore --list /private/backup.dump`; connection lấy từ cấu hình private, không đưa password trong command.
3. Restore diễn tập vào **DB riêng mới**, không restore đè target. Xác nhận table/constraint/index/data và app smoke bằng role hạn chế; kiểm grants/owner/extension riêng. Ghi thời gian để đối chiếu RPO/RTO đã được nhóm chốt; không suy ra RPO/RTO từ drill local nhỏ.
4. Preflight chỉ đọc schema/data/effective grants theo runbook, kiểm PUBLIC/membership/NOINHERIT/quyền cột. FAIL thì dừng, báo nguyên nhân; không cấp rộng để vượt checker. `db:preflight` đã có trong backend; dùng đúng mode/biến môi trường trong runbook.
5. Owner áp **duy nhất migration006 đã review nếu target chưa áp**, SHA256 `9028e7d13692c3dff1cf7f5b21e2f85169fbb8d3855254a7e566ba69f1cf1bf4`, và grants riêng; preflight lại. Không chạy lại mù migration hoặc sửa001–006. Runtime/API và operator nội bộ tách biệt; operator SELECT nguồn + SELECT/INSERT Snapshot + UPDATE(id) courses cho FOR SHARE, không dùng trong browser/API. UPDATE(id) là khả năng sửa ID thật đã được chấp nhận, không cấp UPDATE toàn bảng.
6. Quân/Tú smoke trên dữ liệu chỉ định: auth/Analytics/Watch/Audit/capture/retry, đối chiếu frozen batch giữ ID/value/created_at. Ghi các mutation giới hạn và xử lý dữ liệu kiểm đúng kế hoạch. Fault injection, autoseed, reset, concurrency phá lỗi và full load vẫn ở DB test riêng.
7. Bàn giao target alias/SHA/time, backup reference không nhạy cảm, preflight/grants và smoke expected/actual, finding/pending và quyết định rollback/forward fix. Không DROP cột/data để lùi app. Chỉ đóng #50/#51 khi đủ AC riêng của các issue đó.

## Diễn tập local đã thực hiện — phạm vi hạn chế

Docker PG14.24 riêng, schema `s7_tu_d0_analyzed`; dùng `pg_dump --format=custom --schema=s7_tu_d0_analyzed --no-owner --no-acl`, restore vào DB local **mới** `edutrack_s7_restore_test`, `--exit-on-error`. Backup chứa dữ liệu test/password hash nên nằm ngoài Git với mode0600. Không publish dump.

Đã đối chiếu **16 bảng** sau restore: số hàng và SHA256 của tập hàng sắp xếp khớp nguồn tại thời điểm backup. [Kết quả và phạm vi](evidence/sprint7-tu-d0/local-restore-check.json). Các dòng Watch tăng từ18.000 lên18.001 sau core smoke là có chủ đích; drill backup sau smoke, không nhận đây là fixture khởi đầu cho load.

Có thể kiểm lại bằng `S7_BACKEND_DIR=/absolute/backend node scripts/sprint7-verify-local-restore.cjs /absolute/private/fixture.json`. Script chỉ đọc, giới hạn loopback DB test, không tự backup/restore/drop. DB đích kiểm có tên cố định như trên.

Drill dùng `--no-owner --no-acl`: **chưa kiểm phục hồi role/grants/ownership**, full database/extensions/cloud recovery, app trên bản restore, RPO/RTO hay target Neon. Vì vậy #50 tiếp tục mở. Bước tiếp theo là nhóm chỉ định target và kế hoạch triển khai; không yêu cầu chạy lại toàn bộ S6 để chờ Neon.
