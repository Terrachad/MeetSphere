import { defineConfig } from '@playwright/test';

const PORT = 3100;

// Chrome's fake devices stand in for a webcam and microphone: a test pattern and a tone.
const FAKE_MEDIA = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    viewport: { width: 1891, height: 884 },
    permissions: ['camera', 'microphone'],
    launchOptions: { args: ['--disable-gpu', '--mute-audio', ...FAKE_MEDIA] },
  },
  projects: [
    { name: 'desktop', testIgnore: /phone\.spec/ },
    { name: 'phone', testMatch: /phone\.spec/, use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
  ],
  // Development server: sign-in needs BETTER_AUTH_SECRET in production mode, and tests never read .env files.
  webServer: {
    command: 'npm run dev',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
