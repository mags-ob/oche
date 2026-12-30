import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'app/screens',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  use: {
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 780 } } },
    { name: 'portrait', use: { viewport: { width: 820, height: 1180 } } },
    { name: 'tablet', use: { viewport: { width: 1180, height: 780 } } },
  ],
});
