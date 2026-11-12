# Tú — inventory raw sáu lượt tải NFR-05

Refs #46 #45 #50 #47. Ngày 12/11/2026; Codex hỗ trợ Tú rà chỉ đọc. Gửi Quân xác minh vị trí lưu gốc trước điều tra/sửa và đo lại.

**Kết luận:** `NOT_FOUND_IN_CHECKED_LOCATIONS` cho raw sáu run cũ và monitoring/config/reset tương ứng. Không kết luận dữ liệu bị mất hoặc không tồn tại ở máy/phiên khác. Chưa thể tái tính độc lập finding hoặc nhận NFR-05 đạt.

> Bổ sung mới: [collector, snapshot và bounded smoke10VU đã được kiểm](sprint7-tu-independent-completion-20261112.md). Bộ mới giúp thu evidence cho lượt sau; không thay sáu run cũ hoặc đổi trạng thái thiếu raw lịch sử bên dưới.

## Đã tìm thấy

| Nhóm | Vị trí | Giá trị sử dụng và giới hạn |
| --- | --- | --- |
| Harness tải | `tests/sprint7/load/`; snapshot `/workspace/work/tu-s7/snapshot/tests/sprint7/load/`; [PR149](https://github.com/edutrack-lms/edutrack-lms/pull/149) | Dataset/seeder/workload/comparator đã có; không phải kết quả chạy tải |
| Kế hoạch/metadata | [sprint7-load-plan.md](sprint7-load-plan.md) | D0 dừng ở setup, 0 workload iteration; không nhận là một trong sáu run |
| Synthetic fixture/input QA | `/workspace/work/tu-s7/private/`, `/workspace/work/tu-s7-review/private/` | Credential/input private, không đưa vào Git; fixture smoke/admin đã mutated, không tái dùng làm baseline sạch |
| Preflight/core smoke | `docs/evidence/sprint7-tu-resume-20261111/preflight.json`, `core-smoke.json` | Prerequisite local; không thay reset/fingerprint/invariants từng run cũ |
| S6 SQL EXPLAIN/catalog | [s6-source-explain.json](evidence/sprint7-tu-d0/s6-source-explain.json) | Mẫu nguồn S6, không phải P95 API Sprint7 |
| S7 bốn query plans/inventory | [report126](evidence/sprint7-tu-pr157-review-20261112/api-probes.json) | Backend `0304f48`, runner `298620c`; bốn plan đơn lẻ và16 bảng trước/sau GET, không phải tải100/1000 |
| Recovery/restore guards | `docs/evidence/sprint7-tu-recovery-20261109/`, `docs/evidence/sprint7-tu-restore-guards-20261109/` | Backup/restore/guard evidence riêng, không phải load reset trace |
| Finding P95 được reviewer công bố | [review PR154](https://github.com/edutrack-lms/edutrack-lms/pull/154#pullrequestreview-5844149067), [review PR155](https://github.com/edutrack-lms/edutrack-lms/pull/155#pullrequestreview-5844156653) | Chỉ số tổng hợp lịch sử; chưa có raw hỗ trợ để tái tính |

Giữ nguyên finding lịch sử: workload35,02→85,57ms (**+144,33%**); overview**22,13%**, videos**95,56%**, quizzes**62,21%**, risk**64,83%**. Không gọi đây là phép đo lại tại main `59a203c`; không suy pool wait là nguyên nhân duy nhất hoặc EXPLAIN đủ cơ sở thêm index007.

## Cụ thể còn thiếu — nhờ Quân đối chiếu vị trí gốc

| Gói cần nhận | Thành phần cần có | Tình trạng |
| --- | --- | --- |
| Sáu raw/summary | pair1/2/3 ×100/1000VU; metric steady `s7_*`, samples/checks/failures, timestamp và exit status từng run | NOT_FOUND_IN_CHECKED_LOCATIONS |
| Run envelope từng summary | SUT SHA, harness SHA/hash, k6/Node/PG version, config/hardware/index hashes, seed/asOf/dataset fingerprint; nếu summary dùng script cũ cần giữ bản script thực chạy | NOT_FOUND_IN_CHECKED_LOCATIONS |
| Monitoring time series | Generator/SUT/DB CPU/RAM; VU duy trì, throughput/error, connections/pool wait; mốc warmup/steady/cooldown cùng clock và liên kết run | NOT_FOUND_IN_CHECKED_LOCATIONS |
| Cấu hình cũ thực tế | Pool settings, index catalog, CPU/RAM/container limits và generator có cùng máy với SUT/DB không; gắn từng run | NOT_FOUND_IN_CHECKED_LOCATIONS |
| Reset trace từng run | Log tạo/reset fixture sạch; counts/fingerprint/invariants trước/sau từng run; không thay bằng fixture hiện đã smoke | NOT_FOUND_IN_CHECKED_LOCATIONS |
| Comparator gốc | Input/output và raw mà các cờ `monitoringValid`/`fixtureResetVerified` tham chiếu | NOT_FOUND_IN_CHECKED_LOCATIONS |

Có thể gửi đường dẫn private/artifact và metadata không nhạy cảm trước; không dán credential/token/dump lên nhóm hoặc Git. Chưa nhận raw thì ghi thiếu, không dựng lại raw cũ từ số P95 tổng hợp.

## Vị trí và cách đã tìm

- Filename/metadata của phần đọc được trong `/workspace` và `/tmp`; loại `node_modules`, `.git`, `.npm`, `coverage`, `attachments`. Lượt tìm inventory xem736 tệp `/workspace`,152 tệp `/tmp` trong phạm vi lọc; đây không phải tổng mọi file của máy.
- Tìm nội dung JSON/JSONL/log/txt/csv/ndjson bằng `s7_workload`, `s7_steady_identities`, `monitoringValid`, `fixtureResetVerified`, `baselineP95ms`, `degradationPercent`, `http_req_duration`, `vus_max` và tên pair-summary. Match rộng `s7_` chỉ là schema trong fixture/preflight/recovery, không có metric/envelope tải.
- Đối chiếu `/workspace/work/tu-s7`, `tu-s7-review`, `tu-s7-ci`, `/workspace/.edutrack-cloud` và các thư mục evidence D0/recovery/restore/resume/review/CI của Tú. `/tmp/edutrack-s7-tu-private` và `/workspace/.edutrack-cloud/private` hiện không tồn tại.
- Đọc body/discussions/reviews [PR149](https://github.com/edutrack-lms/edutrack-lms/pull/149), [154](https://github.com/edutrack-lms/edutrack-lms/pull/154), [155](https://github.com/edutrack-lms/edutrack-lms/pull/155), [157](https://github.com/edutrack-lms/edutrack-lms/pull/157), [issue46](https://github.com/edutrack-lms/edutrack-lms/issues/46). Không thấy link raw tải; PR154/155 có link backend unit summary nguồn298620c. Issue46 không có body/comment ở thời điểm đọc.
- **Giới hạn:** không đọc được `/tmp/codex-daemon-1000`, `/tmp/crssync-cRsaIC`, `/tmp/crssync-ifvYxp` do permission denied. Không suy nội dung các thư mục đó hoặc artifact chưa liên kết/máy khác. Chưa duyệt toàn bộ mọi Actions artifact trong tổ chức.

## Trình tự tiếp theo với Quân

1. Nhận vị trí raw, xác minh liên kết sáu summary ↔ config/monitoring/reset. Chỉ dùng lượt hợp lệ, tách thiếu evidence khỏi kết luận sản phẩm.
2. Cùng Quân chốt môi trường test riêng và điều tra từ số liệu trước chọn sửa pool/query/index. Chưa đủ căn cứ thì chưa thêm migration007.
3. Sau khi thống nhất máy/SUT/DB/generator và phương án sửa, chạy ba cặp100/1000VU trên cùng revision/config/dataset logic; mỗi run bắt đầu fixture sạch có bằng chứng. Ghi SHA thực tế cho lượt mới, không gắn nguồn cũ thành main mới.
4. Giữ nguyên tiêu chí: median P95 suy giảm **<20%** cho từng endpoint và toàn workload; failures **<1%**, checks **≥99%** trong mỗi run hợp lệ; warmup60/steady300/cooldown30s, think3s theo plan. Chưa chạy comparator bằng metadata giả.

Đợt inventory không chạy tải/seed/reset, không đổi pool/index/migration/DB và không thao tác Neon. #46 tiếp tục mở; #50 **ROLLOUT_PENDING**. [Report SEC riêng](sprint7-tu-sec-acceptance-20261112.md).
