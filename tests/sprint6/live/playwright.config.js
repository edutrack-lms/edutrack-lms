import { defineConfig } from '@playwright/test';

// Explicit opt-in integration run, separate from the fixture-only browser suite.
export default defineConfig({
  testDir: '.', testMatch: 'analytics.live.spec.js', workers: 1, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5196', browserName: 'firefox' },
  webServer: {
    command: 'node server.cjs', cwd: import.meta.dirname,
    url: 'http://127.0.0.1:5196/health', reuseExistingServer: false, timeout: 60000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
});
