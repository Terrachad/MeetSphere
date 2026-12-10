import { readFile } from 'node:fs/promises';
import { expect, test, type Download } from '@playwright/test';
import { signUp, startAndJoin } from './helpers';

async function looksLikeVideo(download: Download) {
  const bytes = await readFile((await download.path())!);
  const isMp4 = bytes.subarray(4, 8).toString('latin1') === 'ftyp';
  const isWebm = bytes.readUInt32BE(0) === 0x1a45dfa3;
  return { name: download.suggestedFilename(), size: bytes.length, isVideo: isMp4 || isWebm };
}

test.beforeEach(async ({ page }) => {
  await signUp(page);
  await startAndJoin(page);
});

test('recording the room saves a video file to this computer', async ({ page }) => {
  await page.getByRole('button', { name: 'Record' }).click();
  await expect(page.getByText('Recording', { exact: true })).toBeVisible();
  await page.waitForTimeout(3000);

  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: /stop recording/i }).click();
  const file = await looksLikeVideo(await saved);

  expect(file.name).toMatch(/^meetsphere-[a-z]{3}-[a-z]{4}-[a-z]{3}-\d{4}-\d{2}-\d{2}-\d{4}\.(mp4|webm)$/);
  expect(file.isVideo).toBe(true);
  expect(file.size).toBeGreaterThan(20_000);
  await expect(page.getByRole('button', { name: 'Record' })).toBeVisible();
});

test('leaving while recording saves the file instead of losing it', async ({ page }) => {
  await page.getByRole('button', { name: 'Record' }).click();
  await page.waitForTimeout(1500);
  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Leave' }).click();
  expect((await looksLikeVideo(await saved)).isVideo).toBe(true);
  await expect(page).toHaveURL(/\/$/);
});
