# QA ba bộ expected chính thức Sprint 6

Refs #139, #145, #146, #147, #13, #40, #42.

Quân tiếp nhận thực thi từ Tài ngày 07/11/2026. Expected cố định được chép từ `docs/analytics-metrics-spec.md` (#146 head `85dba68`), không sinh từ service Analytics. Helper ở `backend/tests/helpers/official-analytics.js` dùng chung cho Node integration và Chromium. Node test tự chạy trong job Backend CI; sáu browser cases được nối sau regression hiện hữu trong job `sprint4-api-tests`.

Mỗi lượt tạo schema và hai role LOGIN riêng. Owner chỉ khởi tạo input và kiểm DB; ứng dụng dùng runtime, capture dùng operator theo policy `UPDATE(id)` đã chốt. Thử nghiệm kết thúc sẽ xóa đúng schema/role của lượt đó. Database gốc phải là DB test local riêng; không dùng Neon chung.

## Chạy lại local

1. Dùng Node 22, PostgreSQL 14+, DB test rỗng chỉ dành cho lượt QA này. Tài khoản bootstrap cần tạo schema/role; mật khẩu dùng SCRAM. Đặt thông tin kết nối trong JSON **ngoài repository**, quyền `0600`, với các khóa `host`, `port` (số), `database`, `user`, `password`. Host chỉ nhận `127.0.0.1`/`localhost`; tên DB phải có `test`/`qa`, hoặc `edutrack_s6_quan_YYYYMMDD`. Không commit file cấu hình/JWT và không trỏ cấu hình này tới DB chứa dữ liệu dùng chung.
2. Chạy `npm ci` trong `backend`, `frontend`, `tests`; cài browser bằng `npx playwright install chromium` trong `tests`. Có thể đặt `S6_CHROMIUM_EXECUTABLE` tới Chromium local đang có; report ghi phiên bản thực tế.
3. Chạy từ thư mục gốc repository, thay đường dẫn bên dưới bằng file private của mình:

```sh
node tests/sprint6/official/run-local.cjs prepare /absolute/private-db.json
node tests/sprint6/official/run-local.cjs backend /absolute/private-db.json
node tests/sprint6/official/run-local.cjs lint /absolute/private-db.json
node tests/sprint6/official/run-local.cjs build /absolute/private-db.json
S6_EVIDENCE_DIR=/absolute/new-evidence-directory node tests/sprint6/official/run-local.cjs browser /absolute/private-db.json
```

`prepare` chỉ dùng một lần trên DB test rỗng: áp 001–006 ở public trước khi các test schema chạy song song, tránh tranh tạo extension và bảo đảm test users có bảng gốc như CI. Launcher ghi đè toàn bộ biến DB trước khi load ứng dụng, không bật `CI=true`, không in cấu hình bí mật. `build` dùng `VITE_API_URL=/api/v1`; harness loopback port 5198 proxy tới API thật. Không bật Backend/Frontend khác trên cổng này. Token chỉ lưu ở `official-session.json` bên cạnh cấu hình private; tắt trace/video/storageState artifact.

4. Kiểm `official-results.json`, sáu ảnh trước/sau và exit code. JSON có checkout SHA, hash nguồn QA, diff sản phẩm với `01a3c63`, phiên bản Node/PG/browser, từng actual API/snapshot, từng attempt điểm thô, kết quả frozen. Git checkout cần có commit tham chiếu `01a3c63`; job browser CI dùng `fetch-depth: 0` cho bước này. Khi chạy trên source chưa commit, ghi rõ trạng thái đó trong report; CI artifact là kết quả của merge ref cụ thể, không tự coi `testedCheckout` local là head mới nhất.

## Những gì được đối chiếu

- Cold-start: `0 / 0 / null / null / null / null`.
- In-progress: `3 / 2 / 62.50 / 50 / 0 / 1250`.
- Benchmark: `4 / 7 / 70 / 71.43 / 50 / 4750`.
- Thứ tự: totalStudents / submittedStudentQuizPairs / averageScore / passRate / completionRate / totalWatchTime.
- API thật create/publish/start/submit quiz; 100 câu multiple hợp lệ tổng 20000 điểm cho 11999 và 12000; mỗi câu <=999 điểm, body <32KB. Kiểm từng học viên và headline không phụ thuộc page 1/2/99.
- Phép tính QA riêng đọc submissions/answers/progress/counter thô, không import SQL nguồn Analytics hoặc hàm passed của sản phẩm. So sánh thêm operator Snapshot và giao diện build thật; không mock DTO.
- Capture ba runner đồng thời chỉ một creator; retry CLI giữ nguyên 6 bản ghi. Sau enroll/submit/sample mới, live thay đổi; snapshot ngày 07/11 giữ id/value/created_at, nhãn test 08/11 nhận current-state mới. Đây là nhãn kỳ test, không mô phỏng scheduler hay dựng lại lịch sử.
- Bộ Node bổ sung lỗi/quyền Watch, no-required, historical completed, partial snapshot conflict và audit HTTP rollback. Các ca atomic batch/capture-delete/membership/10→20→30 tiếp tục nằm trong hồi quy Backend hiện hữu.

Progress video và counter Watch Time baseline là **input tổng hợp** theo bảng của Linh. Sample +1 giây qua HTTP chỉ kiểm API instrumentation/retry/độc lập Progress, không được nhận thành playback telemetry. Native Player evidence tiếp tục giữ nguồn của An #147 (`cc62366`, product `01a3c63`); không đổi tên người thực hiện hoặc nguồn SHA. Không mở lại Sprint 5, không thêm scheduler, histogram/module DTO hoặc load test 1000 users.
