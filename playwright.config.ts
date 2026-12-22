import { defineConfig, devices } from '@playwright/test';

// The tests run against the production build, because only the build contains the security policy.
export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: true,
  timeout: 15_000,
  use: {
    baseURL: 'http://localhost:4173/Plan2Config/',
    // Optional path to an installed Chromium, otherwise the one from "playwright install" is used.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] }, testMatch: 'layout.spec.ts' },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --strictPort',
    url: 'http://localhost:4173/Plan2Config/',
  },
});
