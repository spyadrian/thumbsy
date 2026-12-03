import { defineConfig, devices } from '@playwright/test';

// Journeys run in a real browser against the real server and the local MariaDB.
export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm run start -w @thumbsy/server',
      cwd: '../..',
      url: 'http://localhost:3000/api/status',
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'npm run dev -w @thumbsy/web',
      cwd: '../..',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
    },
  ],
});
