import { defineConfig } from '@playwright/test'

// Every test passes its environment on to the app: see `QUIET` in electron/main.cjs.
process.env.KEYLIXIR_TEST_QUIET = '1'
// Nobody answers there: no test may ask GitHub. See `TEST_UPDATES`.
process.env.KEYLIXIR_TEST_UPDATES = 'http://127.0.0.1:9/'

/** Whole app, on the simulated keyboard. Each test opens its own copy with an empty data folder. */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  forbidOnly: !!process.env.CI,
  workers: process.env.CI ? 1 : 3,
  fullyParallel: true,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
})
