// tests/playwright.config.js
//
// Thay cho helpers/app.js kiểu node:test cũ. Playwright tự spawn backend làm
// process con qua `webServer`, rồi gọi HTTP thật vào đó — KHÔNG import code
// backend trực tiếp, nên không cần backend export theo dạng factory function
// gì cả. index.js chạy y nguyên như khi Quân/Tú tự chạy tay.
//
// GIẢ ĐỊNH cần xác nhận (chỉ đọc backend/, không sửa):
//   - `node index.js` chạy được từ trong thư mục backend/ (đúng theo cây thư
//     mục hiện tại: backend/index.js là entry point).
//   - Backend đọc port từ process.env.PORT. Nếu index.js hard-code port khác,
//     đổi biến PORT bên dưới cho khớp.
//   - Backend đọc process.env.DATABASE_URL / JWT_SECRET trực tiếp (nếu dùng
//     dotenv đọc từ backend/.env riêng, dotenv mặc định KHÔNG override biến
//     đã có sẵn trong process.env nên vẫn ăn giá trị Playwright truyền vào —
//     nhưng nên xác nhận thực tế khi chạy thử).

// Nạp tests/.env vào process.env NGAY DÒNG ĐẦU — tạo file .env thôi thì Node
// không tự đọc, phải có dòng này thì DATABASE_URL/JWT_SECRET mới thật sự vào
// được process.env cho cả helpers/db.js lẫn phần webServer.env bên dưới.
import 'dotenv/config';
import { defineConfig } from '@playwright/test';

const PORT = process.env.TEST_BACKEND_PORT ?? 4100;

export default defineConfig({
  testDir: './e2e',
  // Tắt chạy song song: nhiều test cùng ghi vào 1 DB dùng chung, chạy song
  // song dễ đụng dữ liệu nhau (đặc biệt các test đăng ký/suspend user).
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
  },
  webServer: {
  command: 'node index.js', 
  cwd: '../backend',
  port: Number(PORT),
  reuseExistingServer: !process.env.CI,
  timeout: 30_000,
  env: {
      PORT: String(PORT),
      DATABASE_URL: 'postgres://postgres:01256703840aa@127.0.0.1:5432/edutrack_test',
      JWT_SECRET: 'day_la_khoa_access_token_sieu_bi_mat_dai_hon_32_ky_tu_123',
      JWT_REFRESH_SECRET: 'con_day_la_khoa_refresh_token_hoan_toan_khac_biet_456',
    },
},
});