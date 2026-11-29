import { defineConfig, devices } from '@playwright/test';

/**
 * E2E against a real API + seeded database (no mocks).
 * Start Postgres, run `npm run db:setup`, then `npm run e2e -w @sargow/admin`.
 * E2E_API_URL / E2E_BASE_URL override the defaults below.
 */
const apiUrl = process.env.E2E_API_URL ?? 'http://localhost:3100/api/v1';
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:5173';

export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e/.results',
  fullyParallel: false,
  // One shared seeded database: tests change the same users, so run them one at a time.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, storageState: 'e2e/.auth/admin.json' },
      dependencies: ['setup'],
      testIgnore: /screenshots\.spec\.ts/,
    },
    {
      // Run on demand: `npx playwright test --project=screenshots`
      name: 'screenshots',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, storageState: 'e2e/.auth/admin.json' },
      dependencies: ['setup'],
      testMatch: /screenshots\.spec\.ts/,
    },
  ],
  webServer: {
    command: 'npm run dev -- --port 5173 --strictPort',
    url: baseURL,
    reuseExistingServer: true,
    env: { VITE_API_BASE_URL: apiUrl },
  },
});
