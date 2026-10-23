# Chạy EduTrack trên máy An/Tài, cùng dùng Neon

Mỗi người chạy **backend và frontend trên máy của mình**. Các backend cùng kết nối
database `edutrack_integration` của project `edutrack-lms-integration` trên Neon.
Frontend chỉ gọi HTTP API local; không kết nối thẳng database.

## 1. Lấy code và chuẩn bị

- Dùng Node.js 22 và npm, giống phiên bản Node của CI.
- Sau khi PR cấu hình được merge: cập nhật `main`, ghi lại `git rev-parse HEAD`
  khi báo kết quả. Nếu review trước merge, checkout nhánh `codex/neon-database-config`.
- Nhận **chuỗi kết nối Neon hiện có** và mật khẩu demo từ Quân/Tú qua kênh riêng.
  Project: `floral-sea-81928463`, branch `production`, database `edutrack_integration`,
  PostgreSQL 17, Singapore. Không tạo database mới hay reset database chung.

## 2. Cấu hình backend

Từ thư mục repository, trên macOS/Linux:

```sh
cd backend
npm ci
cp -n .env.example .env
```

PowerShell trên Windows:

```powershell
cd backend
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Chỉnh `backend/.env` bằng editor riêng trên máy:

| Biến | Giá trị |
| --- | --- |
| `PORT` | `3000` |
| `DATABASE_URL` | URL thật do Quân/Tú cấp, giữ `sslmode=require` và các tham số của Neon |
| `DATABASE_TRANSPORT` | `auto` |
| `JWT_ACCESS_SECRET` | Một secret riêng, tối thiểu 32 byte |
| `JWT_REFRESH_SECRET` | Một secret khác, tối thiểu 32 byte |

Có thể tạo từng JWT secret bằng lệnh sau, chạy **hai lần**, rồi dán vào hai biến
trong file riêng. Không đưa giá trị thật vào Git, screenshot, issue hoặc tin nhắn nhóm.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

File `.env` trong `backend/` được nạp theo đường dẫn cố định; biến môi trường từ
shell/CI được ưu tiên. `.env.local` không được tự nạp và không ghi đè `.env`.

Kiểm tra database rồi khởi động, vẫn ở thư mục `backend/`:

```sh
npm run db:check
npm start
```

`db:check` chỉ đọc tên database, role của kết nối và phiên bản PostgreSQL.
Với URL runtime Tú bàn giao, mong đợi `status: OK`,
`database: edutrack_integration` và `role: edutrack_backend_an`.
Nếu thấy role owner hoặc role khác, kiểm tra URL trong file private và biến
`DATABASE_URL` của shell có đang ghi đè `.env` hay không trước khi nghiệm thu.
Role đúng chưa chứng minh đủ quyền trên bảng; đối chiếu thêm
[ma trận quyền và checklist runtime](SPRINT5_NEON_RUNTIME_ROLE.md#3-kiểm-tra-thực-sự-chạy-bằng-role-runtime).
Mở [health check](http://localhost:3000/health),
mong đợi HTTP 200 với `status: OK`. Khởi động backend không chạy migration hay seed.
Database chung đã được Tú khởi tạo; chỉ Tú phối hợp áp dụng thay đổi schema/seed.

## 3. Cấu hình frontend

Mở terminal thứ hai, từ thư mục repository:

```sh
cd frontend
npm ci
cp -n .env.example .env
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Với PowerShell, thay dòng `cp -n` bằng:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

`frontend/.env` chỉ cần:

```dotenv
VITE_API_URL=http://localhost:3000/api/v1
```

Mở **[http://localhost:5173/login](http://localhost:5173/login)**. Dùng hostname
`localhost` để khớp CORS backend hiện có. Backend ở đây là backend trên chính máy
An/Tài, không phải `localhost` của Quân. Sau khi sửa `.env`, khởi động lại tiến trình
tương ứng. Biến `VITE_*` được đưa vào mã trình duyệt, nên không chứa `DATABASE_URL`,
mật khẩu DB hoặc JWT signing secrets.

## 4. Kiểm tra tích hợp

1. Đăng nhập `s5.demo.instructor@example.test`: xem Instructor Dashboard và playground Quiz Editor.
2. Đăng nhập student demo phù hợp: xem khóa, Quiz/Result/History và My Courses.
   Mật khẩu lấy từ bàn giao riêng của Tú.
3. Khi cần nộp bài hoặc sửa đề, dùng course/student/quiz kiểm thử riêng có nhãn người
   phụ trách. Giữ nguyên baseline demo để những người khác còn đối chiếu số liệu.
4. Thử dừng backend bằng Ctrl+C rồi chạy lại `npm start`. Kiểm tra `/health`, đăng
   nhập lại và đọc lịch sử quiz. Sau thời gian không hoạt động, gọi `/health` trước
   buổi demo; kết nối đầu tiên có thể chậm hơn khi Neon khởi động lại compute.
5. Báo kết quả kèm SHA, tên môi trường, ID course/quiz, bước tái hiện, HTTP status và
   `requestId`. Không gửi token, mật khẩu hay chuỗi kết nối.

Các tài khoản seed khác: `s5.demo.new`, `active`, `failed`, `passed`, `sticky`,
`outsider` (cùng đuôi `@example.test`). Các lượt nộp/thay đổi trên DB chung được mọi
người nhìn thấy; phối hợp với Tú trước khi thay đổi dữ liệu đã bàn giao.

## 5. PostgreSQL local và CI

`DATABASE_TRANSPORT=auto` chọn:

- Host kết thúc bằng `.neon.tech`: `@neondatabase/serverless` Pool qua WSS/TLS,
  hỗ trợ `connect`, transaction và row locks đang dùng trong Quiz.
- Host local/CI khác: `pg` qua TCP, giữ nguyên PostgreSQL local/CI hiện có.

Pool có tối đa 5 kết nối, timeout kết nối 20 giây, đóng kết nối rảnh sau 10 giây.
Lỗi socket rảnh được xử lý để tiến trình không sập; request sau lấy kết nối mới.
Không tự chạy lại transaction ghi dữ liệu khi gặp lỗi mạng. Pool không giữ Neon
thức bằng heartbeat. Có thể đặt `DATABASE_TRANSPORT=tcp` để kiểm tra TCP trên mạng
cho phép cổng PostgreSQL; `neon-ws` là lựa chọn ép WSS cho URL Neon.

**Test tự động chạy trên DB local/CI riêng**, không dùng `edutrack_integration`.
Ví dụ macOS/Linux, ở `backend/` (thay URL bằng DB test riêng đã khởi tạo của bạn):

```sh
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/edutrack_lms_test \
QUIZ_TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/edutrack_lms_test \
DATABASE_TRANSPORT=auto npm run coverage
```

PowerShell:

```powershell
$env:DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/edutrack_lms_test'
$env:QUIZ_TEST_DATABASE_URL = $env:DATABASE_URL
$env:DATABASE_TRANSPORT = 'auto'
npm run coverage
Remove-Item Env:DATABASE_URL, Env:QUIZ_TEST_DATABASE_URL, Env:DATABASE_TRANSPORT
```

Không đặt `CI=true` khi đang dùng Neon: một số integration test dùng biến đó để
chọn DB cần tạo/xóa schema. Playwright dùng cấu hình DB test trong thư mục `tests/`
theo [README_TEST.md](../README_TEST.md). Khi chuyển lại demo sau test, kiểm tra shell
không còn biến `DATABASE_URL` của test ghi đè `.env` trước khi chạy `npm start`.
CI hiện có vẫn dùng PostgreSQL 14 và không cần secret Neon.

## 6. Khi gặp lỗi

- `ECONNRESET` khi dùng TCP: để `DATABASE_TRANSPORT=auto` với URL Neon; WSS dùng cổng
  443. Giữ xác minh chứng chỉ TLS, không đặt `rejectUnauthorized=false`.
- `db:check` thất bại: kiểm tra private URL, quyền/role, mạng, endpoint và trạng thái
  compute trên Neon. Không dán URL thật vào log để nhờ hỗ trợ.
- Đăng nhập lại sau khi đổi JWT secrets/backend; token cũ không còn hợp lệ.
- CORS: mở FE tại `http://localhost:5173`, API tại `http://localhost:3000/api/v1`.
- Cổng bận: dừng backend/frontend cũ trước khi chạy; `--strictPort` giúp tránh Vite
  tự chuyển sang cổng không khớp CORS.

## Tham chiếu

- [Kết quả kiểm chứng cấu hình ngày 20/10/2026](neon-config-verification-20261020.md)
- [Neon driver: WebSocket Pool cho interactive transactions](https://neon.com/docs/serverless/serverless-driver)
- [Cấu hình TLS/WSS của Neon driver](https://github.com/neondatabase/serverless/blob/main/CONFIG.md)
- [node-postgres Pool: timeout và idle error](https://node-postgres.com/apis/pool)
