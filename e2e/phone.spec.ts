import { expect, test } from '@playwright/test';
import { LANDING, pointDistanceTo, signUp, stage, startAndJoin } from './helpers';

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

test('alone in the room, your picture fills the phone rather than a letterbox', async ({ page }) => {
  await signUp(page);
  await startAndJoin(page);
  await expect.poll(async () => (await stage(page).boundingBox())!.height).toBeGreaterThan(844 * 0.6);
});

test('the keyboard never hides the button that sends a form', async ({ page }) => {
  // The page is laid out to the space above the keyboard; a shorter window stands in for it here.
  await page.setViewportSize({ width: 390, height: 420 });
  await page.goto('/sign-in?mode=create');
  await page.getByLabel(/password/i).focus();
  const create = page.getByRole('button', { name: /create/i });
  await create.scrollIntoViewIfNeeded();
  const box = (await create.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(420);
});
