import { defineConfig } from '@playwright/test'

// The suite runs against a production build served from the same sub-path that
// GitHub Pages uses, so a root-relative asset or link fails here first.
const port = 4321
const basePath = '/cohort-Website/'
const origin = `http://localhost:${port}`

// Playwright's bundled Chromium is the default. Where its download is not
// reachable, PLAYWRIGHT_CHANNEL=chrome (or msedge) drives an installed browser.
const channel = process.env['PLAYWRIGHT_CHANNEL']

export default defineConfig({
  testDir: 'test/e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  reporter: 'list',
  use: {
    baseURL: `${origin}${basePath}`,
    colorScheme: 'dark',
    ...(channel ? { channel } : {}),
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    {
      name: 'mobile',
      use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true },
    },
  ],
  webServer: {
    command: `pnpm build && pnpm preview --port ${port}`,
    url: `${origin}${basePath}`,
    env: { SITE_URL: origin, BASE_PATH: basePath },
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
