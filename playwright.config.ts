import { defineConfig } from '@playwright/test'
const url = process.env.BASE_URL
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  workers: 1,
  timeout: 75000,
  reporter: 'list',
  use: {
    baseURL: url || 'http://127.0.0.1:18932/',
    channel: process.env.PW_BROWSER || 'chrome',
    viewport: { width: 1440, height: 960 },
    locale: 'zh-CN',
  },
  webServer: url
    ? undefined
    : { command: 'pnpm preview:static', url: 'http://127.0.0.1:18932/', reuseExistingServer: true },
})
