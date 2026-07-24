import { defineConfig, devices } from '@playwright/test'

const webPort = process.env.E2E_WEB_PORT ?? '3100'
const baseURL = `http://127.0.0.1:${webPort}`
const launchOptions =
  process.env.E2E_DISABLE_GPU === '1'
    ? { args: ['--disable-gpu', '--disable-software-rasterizer'] }
    : undefined

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    locale: 'pt-BR',
    timezoneId: 'America/Fortaleza',
    launchOptions,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  expect: {
    timeout: 10_000,
  },
  timeout: 45_000,
  webServer: {
    command: 'node scripts/start-e2e-stack.mjs',
    url: `${baseURL}/api/version`,
    reuseExistingServer: process.env.E2E_REUSE_SERVER === '1',
    timeout: 360_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
})
