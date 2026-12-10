import { expect, test } from '@playwright/test';
import { stage } from './helpers';

test('a code that is not a meeting code is turned away with a reason', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Join with a link or code').fill('hello');
  await page.getByRole('button', { name: 'Join meeting' }).click();
  await expect(page.getByText('That doesn’t look like a meeting link or code.')).toBeVisible();
  await expect(stage(page)).toHaveAttribute('data-phase', 'idle');
});

test('a pasted meeting link opens that meeting’s lobby', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Join with a link or code').fill('https://meetsphere.app/m/abc-defg-hjk');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/m\/abc-defg-hjk$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/meeting\s*abc-defg-hjk/i);
});

test('opening a meeting link directly goes straight to the lobby', async ({ page }) => {
  await page.goto('/m/abc-defg-hjk');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(stage(page)).toHaveAttribute('data-phase', 'lobby');
});

test('a broken meeting link says so', async ({ page }) => {
  await page.goto('/m/not-a-code');
  await expect(page.getByText('This meeting link isn’t valid.')).toBeVisible();
});
