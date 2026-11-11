import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright E2E config. Drives the real SPA in a headless browser against the live sandbox
 * backend. Playwright manages the Vite dev server via `webServer` (starts/stops it), so this
 * runs as a one-shot `playwright test`. Creds come from E2E_EMAIL/E2E_PASSWORD (fallback to
 * the provisioned test-a user).
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    headless: true,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
