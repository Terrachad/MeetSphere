import { expect, test } from '@playwright/test';
import { LANDING, pointDistanceTo, signUp, startAndJoin } from './helpers';

test('the whole flow fits an upright phone', async ({ page }) => {
  await signUp(page);
  await startAndJoin(page);
  await expect.poll(() => pointDistanceTo(page, LANDING)).toBeLessThan(1.5);
  for (const name of [/mic on/i, /camera on/i, /leave/i]) {
    const box = await page.getByRole('button', { name }).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  }
});
