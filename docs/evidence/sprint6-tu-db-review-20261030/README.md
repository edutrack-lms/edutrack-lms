# PR #140 — sửa góp ý review ngày 30/10/2026

Hai vấn đề từ review head `897b4bd` đã được tái hiện trước khi sửa:

- Checker báo PASS dù role thực thi được UPDATE một cột Audit/Snapshot. Năm ca mới cho direct, inherited, NOINHERIT, nested NOINHERIT và PUBLIC đều thất bại với checker cũ.
- Quiz A/Q2 có score 50 và chưa đạt nhưng fixture ghi progress 50/false. Assertion mới yêu cầu 0/false thất bại trước sửa.

## Kết quả local mới

| Phạm vi | Kết quả |
| --- | --- |
| PR #140 độc lập, chưa ghép Backend #139 | 232 PASS / 0 FAIL / 0 SKIP |
| Coverage dòng Backend theo cấu hình CI | 92.20% |
| Bộ DB trong lượt trên | 24 PASS |
| Database constraints | PASS |
| Đối chiếu riêng ba fixture với nguồn metrics #139 f09ac19 | 3/3 PASS; headline không đổi |

Node 22.23.4, PostgreSQL 14.24, xác thực SCRAM bắt buộc password, container/schema riêng. Test role dùng password riêng. Mọi cột Audit/Snapshot và mọi cột courses ngoài id được thử cấp UPDATE, thực thi rồi rollback; checker và preflight READ ONLY đều phải từ chối. UPDATE toàn bảng courses cũng bị từ chối. Bộ quyền tối thiểu đề xuất vẫn PASS sau khi thu hồi quyền sai.

Fixture mới: A/Q2 score **50**, lesson_progress **0/false**; A/Q1 giữ **100/true** sau best 100/latest 0. Test kiểm cả bốn hàng progress Quiz khớp lịch sử đạt; rerun giữ nguyên activity/passwords. Ba bộ headline vẫn: cold-start NULL theo contract; in-progress completion 0; benchmark average 87.50, pass 75, completion 33.33, watch 40. Đây là dữ liệu kỹ thuật, chưa phải ba bộ expected chính thức của Linh.

## Tệp

- [before-fix.txt](before-fix.txt): sáu assertion thất bại trước sửa, không phải lỗi hiện tại.
- [db-tests.txt](db-tests.txt): 24 ca DB đạt sau sửa.
- [backend-coverage.txt](backend-coverage.txt): lượt đầy đủ của PR #140, 232/232.
- [constraints.txt](constraints.txt): kiểm constraints trên DB riêng.
- [fixture-check.json](fixture-check.json): ID local, progress và expected/actual headline, không credentials; schema đã dọn sau kiểm.
- [verification.json](verification.json): môi trường, hash mã nguồn, phân biệt các lượt test.

GitHub CI xanh ở head **897b4bd trước review** đã được Quân xác nhận. Bản sửa mới phải có CI trên head mới; các log ở đây là local, không thay kết quả GitHub Actions. Lượt 227 trước review và 237 ghép #139 vẫn là lịch sử riêng, không cộng/gộp vào 232.

Quyền UPDATE(id)/FOR SHARE còn chờ Quân chốt policy hoặc điều chỉnh Backend. Chưa áp schema/quyền/fixture lên Neon chung, không seed/reset/snapshot lại Sprint 5 và chưa đóng #40. AI hỗ trợ sửa code/chạy local validation; cần review và QA độc lập trước nghiệm thu.
