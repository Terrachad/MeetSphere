import { defineConfig } from '@playwright/test';
import { fakeVoiceFile } from './e2e/fake-voice';
import { FAKE_MEDIA } from './playwright.config';

const PORT = 3102;

/**
 * Calls between people, through the LiveKit project in .env. Each run uses a few minutes of its free plan.
 * Its own server and local database, so test accounts never reach the hosted database.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: /calls\.spec/,
  workers: 1,
  retries: 0,
  // A fresh server compiles each route on first use, and every check here waits on a cloud service.
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    viewport: { width: 1891, height: 884 },
    permissions: ['camera', 'microphone'],
    // Everyone in these calls talks: a steady tone from a file, so LiveKit hears who is speaking.
    launchOptions: { args: ['--disable-gpu', '--mute-audio', ...FAKE_MEDIA, `--use-file-for-fake-audio-capture=${fakeVoiceFile()}`] },
  },
  webServer: {
    command: `npm run dev -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
    env: {
      NEXT_DIST_DIR: '.next-calls',
      DATABASE_URL: '',
      LOCAL_DATABASE_DIR: '.data/calls-db',
      BETTER_AUTH_URL: `http://localhost:${PORT}`,
    },
  },
});
