import { defineConfig } from '@playwright/test';

const PORT = 3101;

// Chrome's fake devices stand in for a webcam and microphone: a test pattern and a tone.
export const FAKE_MEDIA = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];

/**
 * The everyday suite runs on its own server with calls switched off, so it never uses the LiveKit
 * account. Calls between people have their own suite: playwright.calls.config.ts.
 */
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
    { name: 'desktop', testIgnore: [/phone\.spec/, /calls\.spec/] },
    { name: 'phone', testMatch: /phone\.spec/, use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
  ],
  webServer: {
    command: `npm run dev -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
    // Empty values override .env, which Next never lets a file do to a variable already set.
    env: {
      NEXT_DIST_DIR: '.next-test',
      DATABASE_URL: '',
      LOCAL_DATABASE_DIR: '.data/test-db',
      BETTER_AUTH_URL: `http://localhost:${PORT}`,
      LIVEKIT_URL: '',
      LIVEKIT_API_KEY: '',
      LIVEKIT_API_SECRET: '',
      R2_ACCOUNT_ID: '',
      R2_ACCESS_KEY_ID: '',
      R2_SECRET_ACCESS_KEY: '',
    },
  },
});
