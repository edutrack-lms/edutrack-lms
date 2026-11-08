# Biên bản D0 của Tú — 09/11/2026 ICT

Baseline product `1fa32e5480174afbb6274cf430481dc2e242990b`; harness đang là thay đổi local chưa commit lúc chạy. Contract source `6bc3a483f6b7004f6e7b3436ada6fe028c098bfb`. Không nhận lượt local này là CI, QA độc lập của người khác hoặc rollout Neon.

Môi trường thực tế: host Node24.19.0 (khác Node22 của lượt S6), PostgreSQL14.24 Docker loopback; k6 Docker1.4.0. Package pg/bcrypt dùng cache backend S6 với package-lock trùng baseline. Không thay cấu hình pool5 của ứng dụng.

| Kiểm tra mới | Actual | Phạm vi |
| --- | --- | --- |
| Dataset + comparator unit tests | 8/8 đạt | Kiểm tính tái tạo, ownership/mix, grade/watch inputs, median/threshold/missing evidence/format export; không phải KPI expected |
| Tạo fixture ba schema mới cùng seed/asOf | Cùng fingerprint `7f64f7eef0ee39e40279b519d688f2b9083ca7383b7e513a1143a8f45a936590` | 1.000 accounts,100 course,4.500 enrollment,18.000 watch,9.000 submission |
| Guard seeder | Từ chối4 ca: remote URL, schema public, private input sai mode, schema đã tồn tại | Không tạo private output hoặc ghi đè fixture cũ |
| Core prerequisite HTTP | Đạt với một student và một instructor | Login/MyCourses/course detail progress/POST progress/watch start-update-retry/basic Analytics; dữ liệu test bị thay đổi sau smoke |
| k6 inspect 100/1.000 | Cấu hình đọc được; đã sửa threshold count sang Counter sau kiểm runtime | Không tạo ra kết quả tải |
| k6 setup trên baseline | Exit108 `BLOCKED_API_NOT_IMPLEMENTED` tại overview; 0 workload iteration | Fail-closed đúng dự kiến; chưa có steady metrics hoặc kết luận #46 |
| Existing SQL EXPLAIN | Có 3 raw plans, read-only runtime/UTC, 49 indexes | [Raw JSON](s6-source-explain.json), chỉ S6 source |
| Local schema backup/restore | 16 bảng khớp count/hash | [Raw report](local-restore-check.json), không bao gồm owner/ACL/roles |

Source harness load ở worktree/nhánh riêng `chore/QA-LOAD-01-sprint7-load`, security/EXPLAIN/drill ở `chore/SEC-ALL-01-sprint7-review`. Hai nhánh chưa commit/push khi lập biên bản. Khi bàn giao chính thức bổ sung commit của harness; không dùng sourceSha product để giấu thay đổi harness chưa commit.

[Checks và SHA256 từng file harness](checks.json) ghi đúng phiên bản local đã chuẩn bị. Container DB local được dừng sau kiểm để tiết kiệm tài nguyên, dữ liệu private vẫn ở workspace/test container; không thay đổi môi trường chung.

Chờ: API mới và exact SHA của Quân; expected nghiệp vụ Linh; máy/SUT/generator/monitoring phù hợp để đo 3 cặp100/1000 cùng revision/reset state; target/backup window cho rollout #50. #45/#46/#50 chưa hoàn tất. Không thêm007 do chưa có EXPLAIN query mới.
