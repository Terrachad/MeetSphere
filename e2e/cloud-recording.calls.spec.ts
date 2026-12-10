import { expect, test } from '@playwright/test';
import { signUp, startAndJoin } from './helpers';

// Uses the R2 bucket in .env: run `npm run r2:setup` once first so the browser may upload to it.
test('a recording goes to your recordings, plays back, and can be deleted', async ({ page }) => {
  await signUp(page);
  await startAndJoin(page);
  await page.getByRole('button', { name: 'Record' }).click();
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: /stop recording/i }).click();
  await expect(page.getByText('Saved to your recordings.')).toBeVisible({ timeout: 30_000 });

  await page.goto('/recordings');
  const row = page.locator('[data-recording]');
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: 'Play' }).click();
  await expect(row.locator('video')).toHaveAttribute('src', /r2\.cloudflarestorage\.com/);
  await expect.poll(() => row.locator('video').evaluate((video: HTMLVideoElement) => video.readyState)).toBeGreaterThan(0);

  await row.getByRole('button', { name: 'Delete' }).click();
  await row.getByRole('button', { name: 'Click again to delete' }).click();
  await expect(page.locator('[data-recording]')).toHaveCount(0);
});
