import { defineConfig, devices } from '@playwright/test'

// FEATURES=all|none runs a fresh server on its own port with those flags (see test:e2e:flags)
const flagMode = process.env.FEATURES
const port = flagMode === 'all' ? 3101 : flagMode === 'none' ? 3102 : 3000
const baseURL = process.env.E2E_BASE_URL || `http://localhost:${port}`

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 60_000,
  // A cold dev server compiles each page on first visit, several at once under parallel workers
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    trace: 'on-first-retry',
  },

  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    // 375px phone width (ui-theme.md requirement)
    { name: 'mobile', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 } } },
  ],

  // Reuses a running dev server; otherwise starts one. Set E2E_BASE_URL to test a deployment.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        // Flag modes run a production build: flags are inlined at build time, and a production
        // server never hot-reloads mid-test. Each mode builds into its own folder.
        command: flagMode
          ? `bunx next build && bunx next start -p ${port}`
          : `bunx next dev -p ${port}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI && !flagMode,
        env: flagMode ? { NEXT_PUBLIC_FEATURES: flagMode, NEXT_DIST_DIR: `.next-flags-${flagMode}` } : undefined,
        timeout: flagMode ? 600_000 : 120_000,
      },
})
