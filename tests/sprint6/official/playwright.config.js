import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: '.', testMatch: '*.spec.js', workers: 1, fullyParallel: false,
  timeout: 60000, retries: 0, reporter: 'list',
  outputDir: process.env.S6_OFFICIAL_RESULTS_DIR || '/tmp/edutrack-s6-official-results',
  use: {
    baseURL: 'http://127.0.0.1:5198', browserName: 'chromium',
    viewport: { width: 1440, height: 1100 },
    // No trace, video or storageState artifact containing private test tokens.
    trace: 'off', video: 'off', screenshot: 'off',
    launchOptions: process.env.S6_CHROMIUM_EXECUTABLE ? { executablePath: process.env.S6_CHROMIUM_EXECUTABLE } : {},
  },
  webServer: {
    command: 'node server.cjs', cwd: import.meta.dirname,
    url: 'http://127.0.0.1:5198/__official/ready', reuseExistingServer: false,
    timeout: 90000, gracefulShutdown: { signal: 'SIGTERM', timeout: 10000 },
  },
});
