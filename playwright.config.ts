import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'app/screens',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL: 'http://127.0.0.1:8099',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 780 } } },
    { name: 'tablet', use: { viewport: { width: 1180, height: 780 } } },
  ],
  webServer: {
    command: 'npm start',
    url: 'http://127.0.0.1:8099/api/health',
    env: { PORT: '8099', OCHE_DB: ':memory:' },
  },
});
