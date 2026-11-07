# Kết quả QA Sprint 6 do Quân tiếp nhận

Refs #139, #145, #146, #147, #13, #40, #42.

Ngày 07/11/2026, Quân tiếp nhận phần thực thi QA còn lại từ Tài. Expected giữ nguyên đặc tả của Linh #146 head `85dba684f308eae3acbe0ee1c2567282e56b1f1d` (đã merge, #42 đã đóng). Không ghi kết quả này thành lượt kiểm của Tài hoặc peer approval.

## Phiên bản và môi trường

- Nhận main `672903b157700e500c93538ee4ca0f848691a703` vào nhánh `feature/BE-SNAPSHOT-01-analytics-foundation` qua merge `2c34ed2dc73af3c3f8911d2606402d1fd1814d0f`.
- Commit nguồn QA `3cc4dd4d164ccba7fd157fb24630b90acb93141b`. Sáu browser cases cuối chạy trực tiếp tại commit này. Backend/lint/build chạy trên cùng nội dung nguồn trước commit; JSON lưu hash để kiểm chứng.
- Product Backend/Frontend/migrations không có diff với `01a3c63f35b0c4ca36d8214911a712592a663925`. Migration 006 giữ nguyên bản cuối của Tú từ #142; không sửa 001–005.
- Node **22.23.4**, PostgreSQL **14.24** (`postgres:14-alpine`), Chromium local **156.0.8078.4**. DB container riêng, SCRAM, bind loopback; cấu hình và JWT nằm ngoài Git. Runtime và snapshot operator là hai role LOGIN hạn chế, preflight PASS; operator giữ `UPDATE(id)` đã chốt.

## Kết quả local

| Kiểm tra | Kết quả |
|---|---|
| Toàn bộ Backend | **255/255**, fail/cancelled/skip = 0 |
| Coverage | dòng/statements **93,75%**, branch **90,78%**, functions **97,24%** |
| Frontend component/unit | **54/54**, fail/cancelled/skip = 0 |
| Lint / production build | Pass; **10 warnings / 0 errors**; cảnh báo bundle >500KB vẫn có |
| Official Chromium QA | **6/6**: baseline và sau activity của cả ba dataset |

Log Backend: [backend-coverage.txt](backend-coverage.txt). Log Chromium: [official-browser.txt](official-browser.txt). [Lint](frontend-lint.txt). [Manifest local](local-validation.json). [Actual API/DB/Snapshot và attempt ledger](official-results.json).

| Dataset | Học viên | Cặp submitted | Điểm TB | Pass % | Completion % | Watch giây |
|---|---:|---:|---:|---:|---:|---:|
| Cold-start | 0 | 0 | null | null | null | null |
| In-progress | 3 | 2 | 62.50 | 50 | 0 | 1250 |
| Benchmark | 4 | 7 | 70 | 71.43 | 50 | 4750 |

Cả sáu headline và từng dòng học viên khớp expected qua API và UI. DB tính riêng từ records gốc, không gọi service/SQL tổng hợp của sản phẩm. Page 1/2/99 limit 1 giữ nguyên headline. Quiz create/publish/start/submit qua HTTP thật; raw 11999/20000 lưu 60 nhưng trượt, raw 12000/20000 lưu 60 và đạt; B có Q1 best 70/latest 40, Progress sticky; E dropped bị loại khỏi mọi mẫu số và Watch Time.

## Activity và frozen

Mỗi course chạy ba capture đồng thời chỉ một creator, đủ sáu metrics. CLI retry giữ nguyên id/value/created_at. Nhãn TIMESTAMP lưu local `2026-11-07 00:00:00` → `2026-11-08 00:00:00`, timezone Asia/Ho_Chi_Minh.

- Cold: enroll std_01 qua API → `1 / 0 / null / null / 0 / null`.
- In-progress: std_01 submit 100 và session API +1 giây (gửi lại cùng counter không cộng đôi) → `3 / 3 / 75 / 66.67 / 33.33 / 1251`.
- Benchmark: C submit đúng 12000/20000 và session API +1 giây → `4 / 8 / 68.75 / 75 / 50 / 4751`.

Snapshot 07/11 vẫn giữ toàn bộ bản ghi cũ dù live đổi. Nhãn kỳ test 08/11 tạo batch mới khớp current-state mới; không mô phỏng scheduler hoặc tái dựng lịch sử. Tracking không sửa Progress. Backend còn kiểm partial snapshot conflict không sửa đè, audit publish/unpublish/delete, JWT actor, các lỗi/no-op và rollback HTTP/DB khi ép lỗi audit. Các test atomic batch, khóa capture/delete, effective grants, PUBLIC/membership/NOINHERIT tiếp tục chạy trong tổng 255.

Ảnh: [cold baseline](cold-baseline.png), [cold sau activity](cold-after-activity.png), [in-progress baseline](progress-baseline.png), [in-progress sau activity](progress-after-activity.png), [benchmark baseline](benchmark-baseline.png), [benchmark sau activity](benchmark-after-activity.png).

## Nguồn bằng chứng và phần còn lại

Progress video và Watch Time baseline là **fixture công thức**, không phải video đã phát thật. Hai phiên +1 giây là API instrumentation, không nhận thành browser playback telemetry. Bằng chứng native Player của An vẫn là #147 head `cc62366a4bab0714c804b34636634a16f5bf6091`, product `01a3c63`, local 9/9; giữ nguyên nguồn và giới hạn. Tú đã Approve DB ở product `01a3c63`; lượt mới không thay thế peer review.

Workflow được nối thêm sáu ca official browser và upload evidence theo `github.sha`, sau regression hiện hữu. Kết quả **CI phải lấy từ run mới trên head cập nhật**; log local không tự biến thành PASS-CI. Sau CI, nhờ thành viên kiểm delta test/CI/tài liệu và Quân quyết định merge #139. Không tự đăng comment, Approve, merge hoặc đóng issue.

Rollout Neon #40 vẫn chờ target/kế hoạch riêng. Không áp migration/grants/seed hoặc chạy test ghi dữ liệu trên Neon chung; Sprint 5 giữ đóng. Cách tái tạo: [tests/sprint6/official/README.md](../../../tests/sprint6/official/README.md).
