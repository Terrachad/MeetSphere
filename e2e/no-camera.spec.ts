import { expect, test } from '@playwright/test';
import { LANDING, pointDistanceTo, signUp, stage } from './helpers';

// No fake devices and no permission: the same as a machine without a webcam, or a blocked prompt.
test.use({ permissions: [], launchOptions: { args: ['--disable-gpu', '--mute-audio'] } });

test('without a camera you are told why, and can still join', async ({ page }) => {
  await signUp(page);
  await page.getByRole('button', { name: /start a meeting/i }).click();
  await expect(page.getByText(/camera blocked|no camera found/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /camera off/i })).toBeDisabled();
  await page.keyboard.press('Enter');
  await expect(stage(page)).toHaveAttribute('data-phase', 'room');
  await expect.poll(() => pointDistanceTo(page, LANDING)).toBeLessThan(1.5);
});
