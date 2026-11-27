# Sửa sai khác API và bàn giao bộ chuẩn bị NFR-01 — 25/11/2026

Refs #49. [Audit ban đầu](sprint8-api-audit-20261125.md) và evidence cũ giữ nguyên nguồn `b521e7f676bf465a30ca0bcf47df2c0992fd1701`; các response cũ trong probes là bằng chứng trước sửa, không đại diện head PR. Commit `b400044` lưu nguyên gói audit/preparation. Lượt này sửa Backend/SRS/OpenAPI; không đổi migrations, pool/index hoặc campaign #46.

| Finding | Thay đổi trong PR | Trạng thái |
| --- | --- | --- |
| API-01 | SRS đánh dấu rõ hai GET chưa triển khai, giữ nguyên yêu cầu và ghi cách đọc hiện tại. Cần peer chọn compatibility endpoint hay sửa yêu cầu; không thêm alias hoặc tự xóa yêu cầu | OPEN — scope decision |
| API-02 | SRS mô tả guest được metadata/outline published, content theo enrolled student/owner/admin | FIXED in proposed docs |
| API-03 | Catalog chỉ nhận page/limit là một chuỗi chữ số không rỗng, positive safe integer; limit <=100, offset safe; chặn repeated/junk/decimal/overflow trước DB | FIXED in code + regression |
| API-04 | OpenAPI bổ sung UUID/400, progress bound, 413 và global error policy/500 cho các operation liên quan | FIXED in proposed docs |
| API-05 | Chuẩn hóa lỗi 5xx ngoài dự kiến về INTERNAL_ERROR, giữ requestId và thông báo chung; giữ riêng 503 ADVANCED_ANALYTICS_DISABLED và domain 4xx | FIXED in code + regression |
| API-06 | SRS hết lượt quiz 403; bỏ 409 template sai ở start/result, submit ghi SUBMISSION_LOCKED và retry 200 | FIXED in proposed docs |
| API-07 | Login schema nonempty (đăng ký vẫn tối thiểu 8); course title nonblank/raw bound, description <=10.000 | FIXED in proposed docs |
| API-08 | SRS progress chỉ cần watchedSeconds, duration lấy server; đồng thời sửa sample submit theo submissionId/selectedOptionIds hiện hành | FIXED in proposed docs |
| API-09 | Course schema bổ sung createdAt date-time | FIXED in proposed docs |

`backend/tests/api-contract-regression.test.js` kiểm lỗi phân trang trước DB, defaults/filter và biên integer; lỗi driver/upstream giả lập không lọt code/detail, domain 4xx và feature-disabled giữ đúng. Test lỗi DB dùng stub, không cố tình làm hỏng DB thật. Backend regression dùng PostgreSQL test mới riêng; các kết quả validation và hash nguồn nằm trong [evidence sau sửa](evidence/sprint8-quan-api-fixes-20261125/README.md).

NFR-01 vẫn **NOT_RUN / NOT_EVALUATED**. [Checklist host và bước đo/tối ưu](sprint8-nfr01-environment-checklist-20261125.md) ghi đầy đủ đầu vào còn thiếu. Không có số P95 sản phẩm để chọn tối ưu; không đổi pool/index theo phỏng đoán. CI bổ sung controls của harness trên server synthetic, không chạy tải sản phẩm tự động.

PR dùng `Refs #49`, giữ issue mở. Cần một thành viên khác Approve theo CONTRIBUTING trước merge; API-01 và qualification/metrics/coverage vẫn là gate còn lại của #49.
