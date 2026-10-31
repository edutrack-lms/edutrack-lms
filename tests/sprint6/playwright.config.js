import { defineConfig } from '@playwright/test';

// Deliberately independent of tests/playwright.config.js: no backend, DB or seed.
export default defineConfig({
  testDir: '.',
  testMatch: 'analytics.spec.js',
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5186', browserName: 'firefox' },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 5186 --strictPort',
    cwd: '../../frontend',
    url: 'http://127.0.0.1:5186',
    reuseExistingServer: false,
  },
});
