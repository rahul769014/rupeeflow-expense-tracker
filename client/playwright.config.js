import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.PLAYWRIGHT_BASE_URL;
const isolated = process.env.RUPEEFLOW_E2E_ISOLATED === '1' &&
  process.env.RUPEEFLOW_E2E_DB_NAME === 'rupeeflow_test';
let target;
try { target = new URL(baseURL); } catch { target = null; }
const localEphemeralTarget = target?.protocol === 'http:' && target.hostname === '127.0.0.1' &&
  Number(target.port) >= 49152 && Number(target.port) <= 65535;
if (!isolated || !localEphemeralTarget) {
  throw new Error('E2E is locked to its isolated local harness. Run `npm.cmd run test:e2e:local` from the project root.');
}

export default defineConfig({
  testDir: './e2e',
  timeout: 60000,
  expect: {
    timeout: 15000,
  },
  fullyParallel: false,
  retries: 0,
  outputDir: '../work/phase7a-playwright-results',
  reporter: [['list']],
  use: {
    baseURL,
    ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
