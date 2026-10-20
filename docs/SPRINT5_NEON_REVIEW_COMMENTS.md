# Nội dung review #124/#125 và cập nhật #116 — Tú

Ngày soạn: 21/10/2026. Dùng đúng mục tương ứng để review/comment trên GitHub.
**Tài liệu này chưa phải review hoặc comment đã được đăng.**

## PR #124 — head b4c0369

Đã đối chiếu evidence tại head `b4c0369e31b3fee2847b2cee5815b0c4d3e655f1`:

- 38/38 file khớp kích thước và SHA-256 trong manifest.
- Đã mở trực tiếp 14 ảnh, đọc 7 JSON và 17 Markdown/DOM snapshot. Không thấy
  mật khẩu, JWT/Bearer token hoặc URL DB chứa credentials trong nội dung đã
  kiểm tra. `isolated-fail.jpg` là kết quả lượt 1 đạt 50/chưa đạt, course
  progress 0%, không phải ảnh login.
- Summary 35+8=43 HTTP checks khớp; không tính thành test CI hay kết quả chạy lại.
- Baseline 5 học viên/3 cặp đã nộp, averageScore 83,33, passRate 66,67%,
  progress 0/0/50/100/100 khớp các JSON và snapshot. Course riêng có lịch sử
  50 → 100 → 0; My Courses giữ 100%/completed và latest 0; Analytics dùng best 100.
- Phân biệt quiz Editor mới trên emptyLessonId với draftQuizId seed; quiz
  published/course draft và khóa đề đã có attempt được phản ánh trong evidence.
- `postgresBackend.ssl=false` không phải trạng thái TLS WebSocket. JSON ghi
  encrypted=true, authorized=true, TLSv1.3 cho client → Neon WSS; không suy ra
  lớp TLS PostgreSQL độc lập từ đó.

Không phát hiện lỗi chặn trong phạm vi tài liệu/evidence đã review. Đây là
review gói evidence lịch sử, chưa phải xác minh live Neon hoặc nghiệm thu
Player/UI độc lập. Giữ #116 mở.

## PR #125 — head bae1560

Đã review phần Database/config tại head
`bae1560667f6001d898e219c8d8ebfd56fccdce4`:

- Auto transport chọn Neon WebSocket Pool cho host .neon.tech và pg cho local/CI;
  các override tcp/neon-ws và điều kiện host được kiểm tra.
- useSecureWebSocket=true, poolQueryViaFetch=false giữ connect/transaction trên
  transport có session; không thêm cơ chế tự chạy lại transaction ghi khi lỗi mạng.
- backend/.env nạp theo đường dẫn cố định, shell/CI ưu tiên, root .env và
  backend/.env.local không ghi đè. Bốn tình huống kiểm tra local ở cwd
  root/backend đều đạt với marker không chứa secrets.
- db:check chỉ đọc database/version; khởi động không tự seed/migrate;
  frontend chỉ có VITE_API_URL, không chứa DB URL/JWT signing secrets.
- 6/6 test hiện có trong database-config.test.js và db.pool.test.js đạt,
  0 fail/skip trên Node 24.19.0 local. Đây không phải test CI Node 22 hoặc
  test live Neon mới.

Không phát hiện lỗi chặn trong phạm vi code/config đã review. README phụ thuộc
tài liệu tích hợp của #124; giữ thứ tự/phụ thuộc merge theo kế hoạch của Quân.

Ma trận quyền runtime và checklist chuyển role đã ghi tại
`docs/SPRINT5_NEON_RUNTIME_ROLE.md`. Role edutrack_backend_an đã tạo/cấp quyền
theo kết quả SQL Neon Tú cung cấp; thông tin kết nối đã bàn giao riêng theo
xác nhận của Tú. Chờ An/Tài xác minh backend thực sự dùng role mới và các luồng
login/Quiz/Progress/Dashboard. Không coi CI hoặc smoke bằng owner là bằng chứng
hoàn tất chuyển role. Restart/idle/reconnect và Player/UI độc lập tiếp tục
theo phân công tại #116/#125.

## Issue #116 — cập nhật DB/handoff

Tú cập nhật:

- Đã ghi nhận fixture #124 và fixture cấu hình #125 thành hai lượt riêng;
  baseline demo chính tiếp tục được giữ nguyên làm mốc đối chiếu.
- Role runtime edutrack_backend_an đã được tạo theo kết quả SQL Neon, cấp
  CONNECT DB, USAGE public và SELECT/INSERT/UPDATE/DELETE trên 13 bảng ứng dụng.
  Owner giữ cho quản trị/migration. Migrations hiện dùng UUID, chưa cần quyền sequence.
- Đã gửi lại URL đầy đủ giữ tham số TLS và tài khoản demo qua kênh riêng cho
  An/Tài theo xác nhận của Tú. Chờ hai bạn xác nhận nhận đủ và kiểm tra
  current_user/db:check/health/đăng nhập bằng role mới.
- Khi kết nối được, thao tác ghi bằng course/student riêng có nhãn người chạy;
  gửi IDs, SHA, môi trường và evidence cho Tú ghi nhận. Không nộp bài/ghi
  progress của tám tài khoản baseline hoặc chạy suite/reset fixture trên Neon chung.
- Đã review offline gói evidence #124 và code/config #125 theo các SHA nêu trên;
  không thay thế xác minh live role backend. An/Tài tiếp tục Player/video và
  UI độc lập. #116 giữ mở, chưa kết luận toàn bộ Sprint 5 đạt.

Chi tiết: `docs/SPRINT5_NEON_RUNTIME_ROLE.md`.
