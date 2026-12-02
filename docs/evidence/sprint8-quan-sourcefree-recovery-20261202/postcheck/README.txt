PR #184 — hậu kiểm cho hai finding P2 của Tú, client date 02/12/2026

Phạm vi và nguồn
- Giữ nguyên toàn bộ 33 file của head fe8cf68a7e2236488511d8d495f47fa6323246b5, private kit trust anchor 977f5a75f50a2052a8b4be7c04246cef877119ce3d4ba8bfba1e761938259ec3 và mọi source/operator đã execution.
- Các file postcheck/ là thu thập/đối chiếu SAU lượt đo. Không nhận coverage mới này nằm trong RTO monotonic10,260509333s hoặc wall-span10,902879395s cũ. Không restore lại hoặc replay accepted API/DB/UI/NFR.

P2-1 — default ACL global và public
- Query cũ INNER JOIN namespace chỉ phủ schema. Query hậu kiểm mới dùng LEFT JOIN namespace để giữ defaclnamespace=0, và LEFT JOIN LATERAL ACL entries để không bỏ mất empty global override.
- Capture rõ scope GLOBAL/SCHEMA, namespace_zero, schema, owner role, object type, grantee/PUBLIC, grantor, privilege, grantability và empty ACL.
- Expected=[] được chứng minh từ full custom dump đã AES-GCM authenticate: TOC có0 DEFAULT ACL entries, schema SQL có0 ALTER DEFAULT PRIVILEGES statements; không lấy actual target làm expected. authenticated-backup-toc.txt giữ nguyên TOC bytes để peer kiểm, có18 ordinary ACL entries.
- Hậu kiểm trực tiếp trên DB recovery giữ lại:4control thật (global grant, public-schema grant, global grant option, empty global override) đều bị query mới phát hiện. Các ca global bị query legacy bỏ mất như Tú nhận xét. Mọi DDL nằm trong transaction rollback; before/after defaults=[] và16table hashes/catalog giữ đúng timed-post-mutation inventory.
- Target DB đã dừng trở lại; demo HTTP200 trước/sau, không cutover. Timestamp nguồn giữ trong default-acl-result.json/postcheck-summary.json. Đây là hậu kiểm mới, không phải4product checks thêm vào8nhóm cũ hoặc14synthetic controls cũ.
- PostgreSQL14 source: https://www.postgresql.org/docs/14/catalog-pg-default-acl.html và https://www.postgresql.org/docs/14/sql-alterdefaultprivileges.html

P2-2 — baseline và source/image binding
- frozen-catalog-data.json là baseline nguyên bytes từ kit, SHA-256 7d2e852c26d1e8c4a8c0ec0acb247c0f5d9ee18ecaa6679332101e786b1d3e73. data[] chỉ có table/count/sha256; các phần khác chỉ catalog/quyền/owner/role flags, không raw application rows hoặc password hashes.
- kit-binding-receipt.json được xuất theo allowlist sau khi authenticate lại toàn bộ private kit. Nối original checkpoint manifest,4source file hashes đúng bytes đã public và baseline hash với trust anchor.3retained container IDs/image IDs/platform linux/arm64 được inspect trước khi khởi động DB cho hậu kiểm; đây là bằng chứng thu thập sau execution, không giả làm telemetry đã có trong lượt đo.
- public-chain-validation.json tính độc lập từ file public:4source hashes,3image IDs,3archive references vàbaseline khớp. frozen-comparison.json tính lại frozen-versus-restored16bảng/catalog và ledger Watch+1/Audit+2/Snapshot+6,13bảng còn lại không đổi.
- Receipt là attestation đối chiếu với manifest private; bản public không cho peer re-hash toàn bộ private manifest. Không xuất private manifest, dump/key/config, hash của secret cấu hình, token/URL kết nối hoặc image archives. Nếu cần kiểm manifest private trực tiếp, owner phối hợp qua kênh private, không thêm secrets vào PR.

Tái tính chỉ từ repo public (chạy trong thư mục evidence gốc; OUTPUT là đường dẫn mới riêng):
node postcheck/source/compare-frozen.cjs postcheck/evidence/frozen-catalog-data.json evidence/restored-inventory.json evidence/post-mutation-inventory.json OUTPUT
python3 postcheck/source/validate-public-chain.py --checkpoint ../sprint8-quan-candidate-qa-20261201/mac-recovery/backup-public.json --receipt postcheck/evidence/kit-binding-receipt.json --source source --baseline postcheck/evidence/frozen-catalog-data.json --output OUTPUT

Giữ riêng các gate
- Nhờ Tú peer delta trên head/CI mới. Chưa nhận peer thay Tú, chưa merge PR#184 hoặc ký Gate50.
- Operator timed-run reference vẫn nguyên bytes và defaults[] cũ có scope schema-only; coverage global+public nằm riêng ở hậu kiểm này. Một lượt future operator thay source phải có version/baseline/hash riêng, không gán lại lượt đã đo.
- Release artifact/target/runtime/media bindings của Tài, T07–T09 và final Mac acceptance tiếp tục riêng. #50/#51 mở, NFR-01FAIL, #46/NFR-05 0/6/NOT_EVALUATED.

TOC raw giữ2trailing spaces do pg_restore ở dòng17/18; không normalize bytes hoặc đổi TOC hash. whitespace-preservation.json ghi ngoại lệ chính xác; mọi file delta còn lại được git diff --check.
