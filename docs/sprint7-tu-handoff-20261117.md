# Tú — bàn giao sau khi PR #159 vào main, 17/11/2026

Refs #45, #46, #47, #50. Người thực thi: Codex hỗ trợ Phạm Văn Tú. Nguồn kiểm mới: `bffaef7f8bf2e3ea71b96916a9239f95610cb876`, Node 22.23.4, PostgreSQL 14.24, Chromium 156. Không nhận kết quả của thành viên khác thành lượt chạy local này.

## Phần đã hoàn tất

- #157 đã merge guard/provenance/CI; #158 đã merge kiểm body isolation, browser CORS, report SEC và bộ thu evidence tải.
- Tú Approve #159 tại head `1bfd883` bằng `vantu242006-wq`: [review5933379606](https://github.com/edutrack-lms/edutrack-lms/pull/159#pullrequestreview-5933379606). Quân merge #159 lúc 21:39 ngày 17/11/2026, giờ Việt Nam; merge commit chính là `bffaef7`.
- Lượt mới dưới đây làm mới bằng chứng kỹ thuật trên main đã tích hợp. Chỉ thêm tài liệu/evidence; không sửa Backend/Frontend, workload/comparator tải, lockfile, workflow hoặc migration 001–006; không tạo 007.

## Kết quả mới, không cộng chồng các suite

| Kiểm tra | Actual | Phạm vi |
| --- | --- | --- |
| Backend regression, 43 test files, concurrency 1 | **368/368 PASS, 0 fail, 0 skip**; lines 94.53%, branches 91.63%, functions 97.50% | Chạy trên DB test mới; bao gồm các fixture kỹ thuật và official S6, không thay expected S7 của Linh |
| HTTP auth/role/validation/feature flag/DTO | **126/126 PASS** | Bốn GET nâng cao và basic API; student/foreign 403, guest/expired/malformed 401, owner/admin 200 hoặc 503 sau quyền |
| GET không ghi DB | **16 bảng count/hash trước/sau khớp** | Admin synthetic được thêm trước inventory; chỉ schema test mới |
| Browser CORS | **12/12 PASS + 1 positive harness control** | HTTP document thật, Authorization preflight/GET; origin local được phép, origin khác bị browser chặn |
| Harness dataset/comparator/evidence | **19/19 PASS, 0 fail, 0 skip** | Unit tests của công cụ; không phải 19 lượt tải |
| k6 inspect 100/1.000 | **2/2 PASS** | Chỉ init/options: constant-vus 100/1.000, 390 s, gracefulStop 30 s; không chạy setup/default/API workload |

[Verification và 221 source hashes](evidence/sprint7-tu-readiness-20261117/verification.json), [Backend summary](evidence/sprint7-tu-readiness-20261117/backend-summary.txt), [HTTP/inventory/plans](evidence/sprint7-tu-readiness-20261117/api-probes.json), [browser](evidence/sprint7-tu-readiness-20261117/cors-browser.json), [tools](evidence/sprint7-tu-readiness-20261117/load-tools-summary.txt), [inspect](evidence/sprint7-tu-readiness-20261117/k6-inspect-summary.json).

### Nguồn thực thi và bảo toàn dữ liệu

Checkout sạch ở `bffaef7` trong lúc chạy, trước khi thêm tài liệu/evidence này. Backend/migrations của main khớp byte với product `0304f48`; 50 file product/runner được xuất từ Git HEAD, đối chiếu manifest trước khi đọc private config hoặc mở DB cho probes. Metadata product `0304f48` và runner `298620c` vẫn giữ đúng nguồn lịch sử. Đây là **lượt chạy mới**, có `checkoutSha:bffaef7`, không phải đổi nhãn evidence cũ.

Chỉ khởi động lại container QA riêng `edutrack-s7-tu-resume` và tạo DB mới `edutrack_s7_tu_final_de6e3f5aea_test`. Áp 001–006 trên public schema trống của **DB mới**; các integration tests tự tạo/dọn đúng schema của chúng. DB ứng dụng cổng 5432, các DB/schema/fixture cũ và volume không bị reset, seed lại hoặc restore đè. Fixture probes mới `s7_tu_final_…` được giữ để đối chiếu; do đã bổ sung admin nên **không dùng làm baseline sạch cho full load**. Sau kiểm, container QA được dừng lại, giữ volume và DB test mới; container ứng dụng cũ không được khởi động.

Input/fixture/password/hash/token, raw logs và harness thực thi tạm nằm ngoài Git trong thư mục private 0700, tệp 0600. Chỉ công bố artifacts đã quét giá trị private thực tế/JWT/connection URI. Public summaries không chứa raw setup_data hoặc bearer token. Hash không thay việc review phạm vi kiểm.

Lệnh dự án để tái tạo regression trên một DB local test riêng đã chuẩn bị và đang chạy: `node scripts/sprint7-backend-check.cjs /ABS/PRIVATE/database.json --regression`. Lượt này dùng harness tạm tương đương, ghi log/coverage ra private và thêm `--test-concurrency=1`; lệnh/hashes/thời điểm nằm trong verification. Công cụ CORS: `node scripts/sprint7-tu-cors-browser.cjs /ABS/PRIVATE/database.json /ABS/PRIVATE/new-cors-report.json`. Unit tooling: `node --test tests/sprint7/load/*.test.cjs`. Không dùng connection ứng dụng/Neon cho các lệnh này.

## #45 — tổng hợp SEC-01–08 cho peer nghiệm thu

| SEC | Bằng chứng hiện có và kiểm mới | Kết luận có giới hạn |
| --- | --- | --- |
| 01 JWT |126 probes có guest/malformed/expired; token/auth regression trong 368 tests | PASS kỹ thuật local; cấu hình credential/domain target còn pending |
| 02 RBAC |Owner/admin, student/foreign và flag-on/off trong 126 probes; precedence auth/ownership trước 503 | PASS trên các route đã kiểm |
| 03 object/body isolation |Suite SEC03 trong regression mới: 32 GET trên 1 TCP, hai owner/cohort, 4 negative controls; submission/progress access regression | PASS kỹ thuật local; không suy thành kiểm cache/CDN mọi môi trường |
| 04 ownership |Foreign 403, mutation/audit denied/no-op regression;16 bảng bất biến qua GET | PASS trên route hiện hữu đã kiểm |
| 05 password/secrets |Bcrypt/auth/safeDTO/probe guards regression; public evidence được quét private values/JWT/URI | PASS trong phạm vi kiểm; không nhận audit toàn history/log/production |
| 06 validation/SQL |59 validation probes trong 126; parser/read-failure/source/URI guard regression; SQL bind parameters | PASS tập input/source đã kiểm; không tuyên bố chặn mọi injection |
| 07 CORS/CSRF |12 browser checks + control mới; Authorization Bearer, không cookie-session | PASS policy local; domain target **PENDING**; cookie-session CSRF **N/A** với cơ chế hiện tại |
| 08 audit |Suite official S6 trong 368 tests: publish/unpublish/delete actor JWT, denied/no-op, rollback khi audit lỗi | PASS hành vi hiện hữu; role-change/grading-policy chưa có route **N/A**; target smoke **PENDING** |

Raw 126 cũ và evidence đã peer review trong #158 tiếp tục giữ nguồn cũ. Bản mới này bổ sung lượt hiện tại; không yêu cầu làm lại các finding đã được Quân chấp nhận. #45 vẫn cần peer chốt phạm vi nghiệm thu và các mục target khi môi trường được chỉ định.

## #46 — đã chuẩn bị, chưa chạy sáu lượt chính thức

Tú xác nhận nhóm **chưa bàn giao raw sáu run cũ hoặc chốt máy/SUT/DB cho chiến dịch mới**. Không tìm thêm được summary có steady metrics chính thức trong `/workspace/work` và `docs/evidence` đã kiểm lần này. Điều đó không chứng minh raw không tồn tại trên máy/phiên khác; [inventory lịch sử và giới hạn](sprint7-tu-load-raw-inventory-20261112.md) giữ nguyên.

[Worksheet readiness/campaign](sprint7-tu-campaign-readiness-20261117.md) liệt kê đầu vào cần Quân/Tú chốt. Snapshot máy hiện tại: cgroup 2 CPU/8 GiB, DB QA giới hạn 1 CPU/2 GiB, generator/SUT/DB cùng host; chưa có xác nhận năng lực và sustained 1.000 VU. Các giới hạn này **không chứng minh 1.000 VU là bất khả thi**, cũng không đủ để ký monitoringValid hoặc nhận phép đo chính thức.

EXPLAIN mới, bằng runtime role trên một course synthetic: overview 0.792 ms, videos 1.365 ms, quizzes 3.059 ms, risk 1.582 ms; catalog 49 index. Đây là bốn mẫu query đơn lẻ, không phải P95 API và không chứng minh nguyên nhân finding tải cũ. Chưa sửa pool/query hoặc thêm 007. Finding lịch sử workload +144.33%, overview +22.13%, videos +95.56%, quizzes +62.21%, risk +64.83% vẫn mở theo đúng nguồn cũ.

## #50/#47 và các đầu vào còn chờ

- #50: reuse [drill backup/restore owner/ACL/app đã có](sprint7-rollout-preparation.md). Cần target alias/DB/schema/release, owner/runtime/operator, backup/retention, RPO/RTO, window, phạm vi smoke và phê duyệt. Trạng thái **ROLLOUT_PENDING**; không thao tác Neon.
- #47: official expected S7-A/B/C/D của Linh và evidence tích hợp của An/Quân được bàn giao theo nhóm; technical fixture hoặc official S6 không thay expected S7. PR160/152 còn theo review riêng tại lúc kiểm.
- Đề nghị Quân peer review ma trận SEC mới và cùng chốt đầu vào tải. #45/#46/#47/#50 tiếp tục mở; không dùng Closes hoặc nhận toàn Sprint7 đạt.

[Nội dung gửi nhóm để Tú sao chép](sprint7-tu-update-to-quan-20261117.md). Chưa gửi tự động, chưa commit/push hoặc tạo PR cho gói này tại lúc soạn.
