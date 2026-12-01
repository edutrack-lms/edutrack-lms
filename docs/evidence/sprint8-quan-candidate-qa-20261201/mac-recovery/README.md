# Recovery candidate trên Mac — 01/12/2026

Người vận hành Quân, application **94b3f4127e9e34a51236275013eb861c8b98e12f**. User chốt Mac-only backup, RPO đúng frozen dataset, RTO mục tiêu≤900giây. Final release chưa freeze; #50/#51 chưa hoàn tất.

[Report nguyên bản](report.json): DB/catalog/preflight/gateway verification **PASS**, quan sátRTO **19,401504875giây**. Restore vào cluster/volume mới, system identifiers nguồn/đích khác nhau. Full database customdump có owner/ACL; không `--no-owner`, `--no-acl`, `--clean` hoặc restore đè.

- Snapshot được export trong repeatable-read/read-only transaction, giữ tới khi pg_dump14.24 xong. [Before](source-before.json), [restored](restored-verified.json), [final](final-verified.json): cả16bảng count/hash, objects/owner/schemaowner, table/column/schema ACL, role attributes/memberships/defaults, indexes/constraints/columns khớp. Chỉ normalize hai forms đã biết của `questions.chk_question_type` theo comparator recovery của Tú.
- Preflight nguồn/đích trước/sauPASS, runtime/snapshot role vẫnNOINHERIT/NOSUPERUSER. Ba lệnh ghi trái quyền bị42501. PostgreSQL role passwords không nằm trong roleSQL; application password hashes trong dump được mã hóa/private.
- [Gateway smoke](candidate-api-smoke.json): 7nhóm/15HTTP, thêmhealth/SPA/mediaRange; Node22.23.5/Linux, runtime files khớp archive. Cổng5173 chuyển tạm sang target đã restore để absolute media URL trỏ đúng recoverygateway. Sau drill sourcefrontend trở lại healthy; nguồn không đổi.
- RTO từ declare recovery, gồm stopgatewaynguồn, xác thực/decrypt backup, loadimages từbundle, tạo cluster/roles, restoreDB/catalog/preflight và app/gateway smoke. Images đã có cache trên Mac; đây là warm recovery, không coldOS/Docker rebuild hoặc mấtMac. Không dùng thời gian pg_restore riêng làm toànRTO.
- Checkpoint alias20261201-94b3f41-8cdae2d0 nằm ngoàiGit/tmp trên Mac. AES256GCM, key/config cùngMac, folder0700/files0600; có images/source archive/checksums/helpercrypto/baseline để Tú/Tài viết source-free runbook. Không cóUSB/off-devicecopy; chưa chốt retention nên không prune/schedule.

## Lịch sử và lỗi operator

[Attempt setup đầu](attempt01-setup-failure.json) dừng vì chưa mount `/app/migrations`, trước khi backup/restore hoặc đổi cổng. Sửa mountread-only rồi dùng checkpoint/target mới.

Lượt sau đã ghi các verification/report và đưa sourcefrontend trở lại, nhưng **operator process exit1** ở bước bookkeeping `FileExistsError` vì global pointer của attempt trước đã tồn tại. [Bookkeeping](bookkeeping.json) ghi rõ; sửa metadata riêng, **không chạy lại recovery**. `operator-executed.py` là bytes thực chạy và có lỗi pointer hậu kỳ; `operator-fixed-not-rerun.py` chỉ sửa path metadata, chưa chạy lại; không mô tả fixedscript là đã được end-to-end nghiệm thu.

`inspector.cjs`/`inventory.cjs` dùng lại phần catalog/data comparator từ `scripts/sprint7-local-recovery.cjs` của Tú, bổ sung exportedsnapshot và identityguard cho targetCompose này. Đây là tooling trong evidence, không runtime/workflow mới.

## Giới hạn ký nhận

Giữ#50/#51 mở tới peer, fullmutation watch/audit/snapshot smoke và pipeline/source-free recovery runbook. Readsmoke không chứng minh các mutation mới; evidence lịch sử vẫn giữ đúng nguồn. Bản restore được so với live source; operator này không tự chạy được khi source đã mất. Kit chứa dữ liệu/images/source/config/keys/baseline nhưng automation source-free còn cần Tú/Tài review. Không chốt toànSprint7/8PASS hoặc NFR/load từ kết quả này.
