# Bằng chứng local #40 — 29/10/2026

> **Lịch sử, trước review 30/10:** checker ở lượt này chưa chặn đủ UPDATE từng cột và fixture A/Q2 dùng progress 50/false. Các role PASS/fixture cũ không chứng minh hai điểm đã sửa. Xem [bằng chứng review mới](../sprint6-tu-db-review-20261030/README.md); không dùng gói cũ để thay kết quả hiện tại. Metadata tác giả năm commit được sửa email liên kết GitHub; bảng ánh xạ SHA ở [ghi chú Git](../../sprint6-tu-git-identity.md).

> **Cập nhật sau lỗi CI #140:** xem [bản sửa xác thực test role và kết quả đúng nhánh PR](ci-auth-fix/README.md). Node 22 + PostgreSQL 14 SCRAM: 227/227, coverage 92.20%; constraints/lint/build đạt. Số 237 dưới đây là bộ ghép #139 trước đó, không phải số test CI của nhánh PR độc lập.

- Implementation DB: commit `2c6f79b` trên baseline main `1fadaa9`.
- Backend phụ thuộc: #139 head `f09ac197f65baf22d2a8364ae4c596b260e23e37`; file DB được ghép byte-identical theo hash trong verification.json.
- PostgreSQL 14 trong container riêng, Node 24.19.0. Không kết nối/ghi dữ liệu Neon chung.
- Backend kết hợp: **237 pass / 0 fail / 0 skip**, line coverage **93.75%**; gồm **19 ca DB mới**.
- Probe role thực tế: **22 checks PASS**, gồm login ứng dụng, ba bộ metrics, capture concurrent bằng operator không phải owner, Watch MAX không đổi progress, frozen snapshot, audit failure rollback/delete retention và từ chối sửa protected table.
- Preflight chỉ đọc kiểm schema/data và quyền hiệu lực của hai role test; thông tin ở roles-preflight.json. Đây không phải xác nhận quyền role Neon của An/Tài.

## Các tệp

| Tệp | Nội dung |
| --- | --- |
| [verification.json](verification.json) | SHA, file hashes, nguồn ghép, kết quả và giới hạn |
| [backend-coverage.txt](backend-coverage.txt) | Log đầy đủ lượt coverage thành công |
| [roles-preflight.json](roles-preflight.json) | Quyền hiệu lực, không credentials |
| [fixture-manifest-initial.json](fixture-manifest-initial.json) | UUID thật trong DB local riêng và trạng thái tổng hợp ban đầu |
| [restricted-role-integration.json](restricted-role-integration.json) | 22 checks và các snapshot/audit ID local |

## Cách đọc và giới hạn

Manifest là **technical fixture**, không phải ba bộ expected M5 đã ký xác nhận và không phải ID fixture Neon. Credentials nằm riêng ngoài repository, không có trong gói này.

Probe đã dùng fixture: benchmark ban đầu có Watch Time 40, sau sample tổng hợp mới thành 70. Snapshot nhãn 29/10 vẫn 40, nhãn 30/10 là 70. Đây là kiểm quy tắc frozen/current-state bằng nhãn kỳ, không phải lịch job đã chạy ngày 30/10 hoặc phục dựng lịch sử. Probe điều chỉnh tracking_started_at trong DB test để mô phỏng elapsed time; không nhận là watch time đã đo từ Chrome.

Các số liệu là **local**, không phải GitHub CI, browser/CDN QA hoặc nghiệm thu Neon. Còn cần Quân review final migration và tradeoff UPDATE(id) cho course row lock, Linh bàn giao ba bộ expected chính thức, Tài đối chiếu độc lập trên SHA tích hợp. Không đóng #40 tự động từ kết quả này.

AI hỗ trợ viết code và chạy validation; nội dung/mức hỗ trợ ghi trong runbook và PR. Source SHA implementation và dependency được tách rõ; không lấy 218 backend/33 frontend từ email của Quân làm kết quả của thay đổi này.
