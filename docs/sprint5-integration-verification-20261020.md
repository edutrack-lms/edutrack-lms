# Nghiệm thu tích hợp Sprint 5 trên Neon — 20/10/2026

**Kết quả: 43/43 kiểm tra HTTP đạt, kèm thao tác trình duyệt Quiz/Editor/Dashboard.**
Đây là bằng chứng tích hợp local trên Neon; không phải số test CI và không kết luận toàn bộ Sprint 5 đã nghiệm thu.

## Phiên bản và phạm vi

| Hạng mục | Giá trị |
| --- | --- |
| Application SHA đã kiểm tra | `81ea926ae84fdf2a06b1d6c74901c84cc5b81415` (main sau #114) |
| Mốc mã seed | `f8f4b24683ca4dd489871bb94fc1e1bddd4007e9` (#120) |
| Database / project | `edutrack_integration` / `floral-sea-81928463` |
| PostgreSQL trong lượt WSS | `17.11 (11592b3)` |
| API local | `http://localhost:3000/api/v1` (listen `127.0.0.1:3000`) |
| Frontend local | `http://localhost:5173` |
| Kết nối trong lượt có xác thực | Neon driver WebSocket, WSS/TLS 1.3; chứng chỉ được xác minh |
| Môi trường thực thi | Máy Quân; backend/frontend từ checkout nêu trên |

URL localhost chỉ dùng trên máy Quân, chưa phải API dùng chung cho máy An/Tài.
Thời điểm từng lần ghi nhận nằm ở trường `recordedAt` của JSON và [nhật ký capture UI](evidence/sprint5-neon-20261020/ui-index.json), định dạng ISO 8601 UTC.

## Kết nối thực tế và giới hạn môi trường


Đăng nhập ban đầu trả 500 `USER_LOOKUP_FAILED`; health cũng trả 500. Thử kết nối
PostgreSQL TCP pooled và direct đều gặp `ECONNRESET`. Chưa kết luận đây là lỗi ứng dụng
hay sự cố từ phía Neon/network chỉ từ mã lỗi này.

Để tiếp tục trên máy hiện tại, bootstrap local cấp một `Pool` từ driver
[`@neondatabase/serverless` chính thức](https://github.com/neondatabase/serverless)
qua WebSocket bảo mật. Đã kiểm tra socket thực tế: `encrypted=true`, `authorized=true`,
TLS 1.3. WSS chỉ kết nối host `*.neon.tech`; không tắt xác minh chứng chỉ.
Phiên kết nối này đọc PostgreSQL `17.11 (11592b3)`.

Adapter và packages chỉ nằm trong `/private/tmp/edutrack-neon-runtime-20261020/transport`,
không sửa application code, package manifest hoặc lockfile của dự án. Vì transport khác
với cấu hình `pg` mặc định trên main, kết quả này xác nhận tích hợp trong phiên local
đã mô tả; chưa xác nhận backend khởi động thông thường bằng `.env` hoặc kết nối TCP đã ổn định.
Chuỗi kết nối chỉ nằm trong bộ nhớ tiến trình. Không lưu mật khẩu demo/token vào evidence.

### Kết quả API: 43 kiểm tra đạt, 0 không đạt

Hai bản ghi chi tiết:

- [35 kiểm tra tài khoản và dữ liệu demo](evidence/sprint5-neon-20261020/authenticated-api.json):
  đăng nhập và `/auth/me` cho 8 tài khoản; Analytics instructor/admin; My Courses,
  History và Result; Start dùng lại attempt active, outsider bị 403, student không đọc được Analytics;
  xác nhận quiz tạo qua Editor đã published và có đủ single/multiple choice.
- [8 kiểm tra sau nộp bài trên dữ liệu riêng](evidence/sprint5-neon-20261020/isolated-postchecks.json):
  ba bài nộp UI; sticky completion/enrollment; retry giữ kết quả cũ; đổi đáp án sau submit trả
  `409 SUBMISSION_LOCKED`; Start lượt thứ tư trả `403 ATTEMPTS_EXHAUSTED`; Analytics dùng best score;
  đối chiếu lại baseline demo gốc và health 200.

Đây là các kiểm tra HTTP có xác thực trên Neon, không phải 43 test mới của bộ test CI.
Không chạy test/reset fixture tự động của repository trên database chung.

### Kết quả thao tác trên trình duyệt

| Luồng | Kết quả đã quan sát |
| --- | --- |
| Instructor Dashboard, khóa demo chính | 5 học viên; 3 cặp đã nộp; điểm trung bình 83,33; tỷ lệ đạt 66,67%; progress 0/0/50/100/100 |
| Quiz Editor playground | Tạo draft → sửa thành 2 câu single/multiple → publish; reload vẫn giữ nội dung và trạng thái published; course vẫn draft |
| Editor của quiz demo đã có attempt | Lưu bị từ chối; UI hiển thị "Đề thi đã bị khóa" và khóa các input/nút chỉnh sửa |
| Sticky Student Dashboard | Latest score 0; course progress 100%; trạng thái Hoàn thành |
| Sticky History/Result | Có lượt 100 rồi 0; lượt gần nhất CHƯA ĐẠT nhưng vẫn mở đáp án vì từng đạt |
| Failed History/Result | 50 điểm, CHƯA ĐẠT, course progress 50%; không hiện đáp án đúng/điểm chi tiết từng câu |
| Active Start/Pause/Resume | Tiếp tục attempt 1/3; radio/checkbox giữ lựa chọn sau tạm dừng và tiếp tục; không nộp attempt seed |
| Outsider Dashboard | 0 khóa học; trạng thái chưa đăng ký khóa nào |
| Course kiểm thử riêng: enroll và Start | Đăng ký thành công; lượt đầu hiển thị single/multiple, không timer |
| Nộp lượt 1 | Single đúng, multiple chọn thiếu → 50 điểm, chưa đạt, progress 0%, chưa mở đáp án |
| Nộp lượt 2 | Single và toàn bộ tập multiple đúng → 100 điểm, đạt, progress cập nhật 100%, mở đáp án |
| Nộp lượt 3 | Form mới không mang lựa chọn cũ; nộp rỗng → 0 điểm, chưa đạt, vẫn completed 100%; hết lượt không còn nút làm lại sau khi history cập nhật |
| My Courses sau ba lượt | Điểm gần nhất 0; 100%; Hoàn thành |
| Instructor Analytics course riêng | 1 học viên/1 cặp đã nộp; best score 100; averageScore/passRate đều 100 |

### Dữ liệu đã thay đổi và dữ liệu được giữ nguyên

1. Playground Editor: lesson `6bf397c0-d920-5035-ac08-61d4a20334c9` đã có quiz
   `a385ae6a-38d3-487f-8fb6-eccafa2eb51b`, tiêu đề `[S5 VERIFY 2026-10-20] Quiz Editor`,
   2 câu, published. Course playground vẫn draft, chưa có enrollment/attempt mới.
2. Bộ dữ liệu tách riêng được tạo cho kiểm tra Submit, không thuộc seed chính:
   - Course `[S5 VERIFY 2026-10-20] Isolated submit`: `578a4af8-42f5-4ffb-93f1-2d6c13fe88ec`.
   - Quiz `669c3db6-956c-4f59-9595-0f2f99b5ff51`.
   - Tài khoản student `s5.verify.20261020@example.test`, không nằm trong 8 tài khoản seed.
   - Có 1 enrollment completed và 3 lượt nộp 50 → 100 → 0.
   - Bộ dữ liệu này được giữ lại làm bằng chứng; không xóa/reset.
   - [Danh sách ID](evidence/sprint5-neon-20261020/isolated-fixture.json).
3. Sau cùng đã kiểm tra lại khóa demo chính: vẫn 5 học viên, 3 cặp đã nộp,
   averageScore 83,33; passRate 66,67%; progress 0/0/50/100/100. Không nộp bài,
   đổi password, thêm enrollment hoặc ghi progress cho 8 tài khoản demo gốc.

### Ảnh và bằng chứng UI

- [Dashboard giảng viên](evidence/sprint5-neon-20261020/instructor-dashboard.jpg).
- [Editor publish](evidence/sprint5-neon-20261020/editor-published.jpg).
- [Quiz bị khóa](evidence/sprint5-neon-20261020/quiz-history-locked.jpg).
- [Sticky Dashboard](evidence/sprint5-neon-20261020/sticky-dashboard.jpg).
- [Failed Result chưa mở đáp án](evidence/sprint5-neon-20261020/failed-result.jpg).
- [Pause/Resume giữ lựa chọn](evidence/sprint5-neon-20261020/active-resume.jpg).
- [Submit đạt 100 và hoàn thành](evidence/sprint5-neon-20261020/isolated-pass.jpg).
- [Submit rỗng sau từng đạt](evidence/sprint5-neon-20261020/isolated-empty-sticky.jpg).
- [History ba lượt](evidence/sprint5-neon-20261020/isolated-history.jpg).
- [My Courses sau ba lượt](evidence/sprint5-neon-20261020/isolated-student-dashboard.jpg).
- [Analytics của course riêng](evidence/sprint5-neon-20261020/isolated-instructor-analytics.jpg).

Các snapshot DOM cùng thư mục ghi lại trạng thái hiển thị, không bao gồm form mật khẩu.

### Phần chưa kết luận

- Chưa nghiệm thu phát video thật, resume/seek, ngưỡng 90%, mất mạng/retry Player trên Neon
  trong lượt này. Bằng chứng CI Player có phạm vi riêng.
- Chưa chạy Browser E2E CI mới hoặc kiểm thử tải/concurrency/rollback trên Neon.
- Chưa xác minh ngưỡng 59,995 và các tình huống phân trang lớn bằng dữ liệu Neon riêng;
  không thay thế các kiểm tra đã có trên backend/CI.
- An/Tài vẫn cần ghi nhận phạm vi nghiệm thu của họ tại #116. Biên bản này không đóng issue
  hoặc kết luận toàn bộ Sprint 5 đã đạt.


## Bản ghi kết nối ban đầu

- [Kiểm tra PostgreSQL/TLS và dữ liệu qua service](evidence/sprint5-neon-20261020/connection-preflight.json), lúc `2026-10-19T19:07:46.838Z` (02:07 ngày 20/10 theo giờ Việt Nam).
- [HTTP health, Course Detail công khai, AUTH_REQUIRED và CORS](evidence/sprint5-neon-20261020/http-preflight.json).
- [Kết nối WSS và đối chiếu dữ liệu trước nghiệm thu đăng nhập](evidence/sprint5-neon-20261020/connection-wss.json), lúc `2026-10-20T04:13:36.527Z`.

Các bản ghi này có trước thao tác tạo quiz playground và tạo course kiểm thử riêng;
trạng thái Editor trong JSON ban đầu không mô tả trạng thái sau nghiệm thu.
`postgresBackend.ssl=false` là số liệu từ phía PostgreSQL sau proxy; trạng thái TLS
client đã được kiểm tra riêng bằng socket (`encrypted=true`, `authorized=true`).

Toàn bộ gói bằng chứng có [chỉ mục và SHA-256](evidence/sprint5-neon-20261020/manifest.json).
Không chứa mật khẩu demo, JWT hoặc chuỗi kết nối có thông tin đăng nhập.
