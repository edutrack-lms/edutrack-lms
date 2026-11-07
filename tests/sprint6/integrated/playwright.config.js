import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.', testMatch: '*.spec.js', workers: 1, fullyParallel: false,
  timeout: 60000, reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5197', browserName: 'chromium',
    launchOptions: {
      ...(process.env.S6_CHROMIUM_EXECUTABLE ? { executablePath: process.env.S6_CHROMIUM_EXECUTABLE } : {}),
      args: ['--autoplay-policy=no-user-gesture-required', '--disable-dev-shm-usage', '--no-sandbox'],
    },
  },
  webServer: {
    command: 'node server.cjs', cwd: import.meta.dirname,
    url: 'http://127.0.0.1:5197/__probe/ready', reuseExistingServer: false,
    timeout: 60000, gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
});
