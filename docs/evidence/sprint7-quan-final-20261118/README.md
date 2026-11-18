# Evidence Quân — 18/11/2026

Refs #45, #46, #47. Scope: QA/tooling độc lập trên main sau #152/#160/#161. **Chưa nghiệm thu toàn Sprint 7.**

| Artifact | Nội dung |
| --- | --- |
| `verification.json` | Checkout, source hashes, runtime comparison, bảo toàn untracked và giới hạn |
| `backend-regression.json` | Regression375/375, coverage94,53%; local PostgreSQL14 riêng, không là CI |
| `unit-guards.json` |21guards/comparator/input; subset của regression, không cộng chồng |
| `runner-infrastructure.json` |10controls synthetic loader/fixedclock/reader/view;0officialS7passes |
| `enabled.json`, `disabled.json` | Compose API smoke6nhóm bật/3nhóm tắt |
| `release.json` |24gatewayGET quyền,16bảng bất biến qua GET, CORSheader smoke và3auditactions theoJWT |
| `before.json`, `after.json`, `persistence.json` |16bảng/quyền/6credentialfiles giữ nguyên qua restart |
| `campaign-inputs.json` |Quyết định release/seed/asOf và hash workload; tính dataset offline, chưa seed/chạy tải |

Không có private input/DBURL/password/JWT, actual payload hoặc raw setup_data trong thư mục này. Raw logs, failed development attempts và credentials giữ trong thư mục ngoài Git0700/0600; chỉ công bố bản lọc đã quét. Report giữ đúng checkout530ae6e và tooling working tree/hash lúc thực thi; không nhận commit tạo sau là source đã chạy.

Tái tạo theo [intake](../../sprint7-official-intake.md), [Compose](../../sprint7-local-compose.md) và [report QA/AC](../../sprint7-quan-final-qa-20261118.md). Backend chạy bằng harness tương đương `sprint7-backend-check --regression`, serial1, coverage/log ở private để không ghi đè artifact cũ. CI mới chưa có cho tới khi Quân mở PR.

Tái sử dụng evidence An3/3 và Tú126probes/CORS12+1 giữ nguyên source lịch sử; đây không phải lượt browser/security126 mới của Quân. NFR05 và official S7-A/B/C/D vẫn PENDING. Chỉ dừng project Compose/test PG vừa tạo, giữ volume; các stack có trước không thay đổi.
