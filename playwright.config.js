// End-to-end tests: the real game in real browsers (Chrome, Firefox, Safari's
// engine, and two phones), driven like a player would.
//
//   npm run e2e:setup   once: installs Playwright and its browsers
//   npm run e2e         builds the test version of the game and runs everything
//
// The test build (`vite build --mode e2e`) is the normal game plus a few
// hooks (src/testing/hooks.js) to finish a level instantly; the production
// build does not contain them. The server functions (/api) are simulated
// inside each test, so no secret and no database are needed.
import { defineConfig, devices } from '@playwright/test';

const external = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: 'e2e',
  // on a home PC the five browsers share the machine and run a few times
  // slower than on GitHub: more room there, the same strictness everywhere
  timeout: process.env.CI ? 60_000 : 120_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: external || 'http://localhost:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure'
  },
  projects: [
    { name: 'chrome', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 720 } } },
    { name: 'safari', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 720 } } },
    { name: 'android', use: { ...devices['Pixel 7 landscape'] } },
    { name: 'iphone', use: { ...devices['iPhone 14 landscape'] } }
  ],
  webServer: external ? undefined : {
    command: 'npm run build:e2e && npx vite preview --outDir dist-e2e --port 4173 --strictPort',
    url: 'http://localhost:4173',
    timeout: 180_000,
    reuseExistingServer: !process.env.CI
  }
});
