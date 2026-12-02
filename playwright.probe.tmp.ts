import { devices } from '@playwright/test'

// Temp probe config (deleted after use): same suite, alternate port, NO
// webServer (this sandbox intercepts node->127.0.0.1, which breaks
// Playwright's port check; the runner script boots serve-dist itself).
export default {
  testDir: './tests/visual',
  testMatch: /.*\.visual\.spec\.ts/,
  snapshotPathTemplate: '{testDir}/baselines/{projectName}/{testFileName}-{arg}{ext}',
  expect: { toHaveScreenshot: { maxDiffPixels: 150 } },
  use: { baseURL: 'http://localhost:4199', serviceWorkers: 'block' },
  projects: [
    {
      name: 'mobile',
      use: { ...devices['iPhone 14'], browserName: 'chromium', viewport: { width: 390, height: 844 } },
    },
    {
      name: 'desktop',
      use: { browserName: 'chromium', viewport: { width: 1280, height: 900 } },
    },
  ],
}
