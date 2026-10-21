# Kiểm chứng cấu hình Neon chính thức — 20/10/2026

Thay bootstrap tạm bằng `backend/config/db.js` của repository. Nhánh cấu hình
được tách từ `main` tại `81ea926ae84fdf2a06b1d6c74901c84cc5b81415`.
Không đưa private URL, mật khẩu, token hoặc JWT signing secrets vào báo cáo.

## Kết quả

| Phạm vi | Kết quả |
| --- | --- |
| Cấu hình pool | URL Neon tự chọn Neon WebSocket Pool; URL local/CI chọn `pg` |
| File cấu hình private | Đã lưu Neon vào `backend/.env` trên máy Quân; file được Git ignore, quyền file 0600; giữ bản local dự phòng trong `.env.local` (không tự nạp) |
| `npm run db:check` | OK, `edutrack_integration`, PostgreSQL 17.11 |
| Neon HTTP/API và pool | **30 kiểm tra đạt, 0 lỗi**, dùng tài khoản/course riêng |
| Restart | Dừng/khởi động lại backend từ repository root, đọc `.env` cùng vị trí; health/login/result đã lưu đều đạt |
| Sau idle | Tiến trình kiểm thử không gọi API/SQL trong 360 giây; `/health` sau đó trả 200 trong 813 ms; login, history và transaction kiểm tra quota vẫn đúng |
| Backend local | **202 tests pass, 0 fail, 0 skip**, PostgreSQL 18 local, DB riêng `edutrack_neon_config_test` |
| Coverage local | Lines 92,20%; branches 89,41%; functions 96%, theo phạm vi routes/services/middleware sẵn có của npm coverage |
| Frontend | `npm ci`; **30 tests pass**, `npm run build` thành công; lint exit 0 với các warning hiện có |
| Dependencies backend | npm install/update báo 0 vulnerabilities sau cập nhật ws và bản vá transitive proxy-addr |

Kiểm tra Neon chạy qua API tại cổng riêng 3127 để không tranh cổng 3000 của máy Quân.
Backend chính thức cũng đã khởi động bằng `npm start` ở cổng 3000. Runtime local:
Node.js 26.5.0; CI của repository dùng Node.js 22/PostgreSQL 14, kết quả CI phải đọc
theo đúng SHA trên PR này, không suy từ kết quả local PostgreSQL 18.

## Các hành vi đã xác minh trên Neon

- Pool kết nối đúng database; backend khởi động với `.env` ổn định dù cwd là root repository.
- Đăng nhập giảng viên; đăng ký/đăng nhập student riêng.
- Tạo course/module/lesson/quiz single + multiple, publish và enroll.
- Đọc đề của student không lộ `isCorrect`; Start lại dùng cùng active attempt.
- Submit đúng toàn bộ được 100, retry giữ nguyên kết quả/thời điểm, đổi đáp án trả 409.
- Lượt sau nộp rỗng được 0; History có hai lượt, My Courses hiển thị latest 0 nhưng
  vẫn hoàn thành, Instructor Analytics dùng best 100.
- Sau restart vẫn đăng nhập/đọc kết quả; sau 6 phút idle vẫn đọc History và trả 403
  `ATTEMPTS_EXHAUSTED` khi Start vượt quota, không tạo thêm lượt.
- So sánh digest submissions/progress/enrollments của course demo trước/sau: không đổi.

Khoảng idle bắt đầu lúc `2026-10-20T16:21:59.905Z`; health sau idle đo được 360,823 giây.
Đây là kiểm tra kết nối lại sau idle, không phải bài kiểm thử tải hoặc mô phỏng mọi
sự cố mạng. Không dựa vào trạng thái Console cũ để khẳng định compute đã suspend.

## Dữ liệu kiểm thử riêng đã thêm

Các ID dưới đây giúp Tú phân biệt với baseline demo. Không chạy lại seed/migration
hoặc xóa dữ liệu chung trong lượt kiểm tra này. Tài khoản dùng mật khẩu ngẫu nhiên
chỉ giữ trong bộ nhớ của script kiểm thử; không thay mật khẩu các tài khoản demo.

| Hạng mục | Giá trị |
| --- | --- |
| courseId | `795e5d8c-02de-47cd-b6d5-8276a000c93f` |
| quizId | `da65ce70-707a-4bf5-8231-93455c458d8c` |
| lessonId | `5868a924-d083-4e67-82df-35823b8cfab1` |
| instructorEmail | `config-69ddef10c7@example.test` |
| studentEmail | `config-student-69ddef10c7@example.test` |

## Chạy lại

- [Hướng dẫn An/Tài chạy backend/frontend cùng Neon](neon-local-setup.md).
- Backend tests: dùng `DATABASE_URL` và `QUIZ_TEST_DATABASE_URL` trỏ DB test riêng,
  rồi `npm run coverage`; không trỏ test tự động/reset fixture vào Neon chung.
- Các kiểm tra Neon ở trên là lượt smoke có xác thực bằng HTTP và truy vấn DB,
  không phải Browser E2E mới, và không thay thế nghiệm thu còn theo dõi ở #116.
