import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: /p2-kltn-profiles\.spec\.js/,
  timeout: 120_000,
  workers: 1,
  reporter: [['list']],
  outputDir: './test-results/p2-kltn',
  use: {
    baseURL: 'http://localhost:5173',
    browserName: 'chromium',
    headless: true,
    viewport: { width: 1440, height: 1000 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  }
});
