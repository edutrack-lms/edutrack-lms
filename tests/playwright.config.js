// tests/playwright.config.js
import 'dotenv/config';
import { defineConfig } from '@playwright/test';

// Cổng và URL dùng chung với CI. Mặc định 3000 đúng với backend/index.js.
const PORT = Number(process.env.PORT ?? 3000);
const BASE_URL = process.env.API_BASE_URL ?? `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1, // nhiều test cùng ghi vào một DB test
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
  },
  webServer: [
    {
      command: 'node index.js',
      cwd: '../backend',
      url: `http://127.0.0.1:${PORT}/health`, // chờ đúng endpoint health
      reuseExistingServer: !process.env.CI,   // local: tái sử dụng nếu đã bật tay
      timeout: 60_000,
      env: {
        ...process.env,
        NODE_ENV: process.env.NODE_ENV || 'test',
        PORT: String(PORT),
        DATABASE_URL: process.env.DATABASE_URL,
        JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET,
        JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET,
      },
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 5173 --strictPort',
      cwd: '../frontend',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});