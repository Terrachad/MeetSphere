import { expect, test } from '@playwright/test';
import { meetingCodeFrom, signUp, stage, startAndJoin } from './helpers';

test.beforeEach(async ({ page }) => {
  await signUp(page);
});

test('a code that is not a meeting code is turned away with a reason', async ({ page }) => {
  await page.getByLabel('Join with a link or code').fill('hello');
  await page.getByRole('button', { name: 'Join meeting' }).click();
  await expect(page.getByText('That doesn’t look like a meeting link or code.')).toBeVisible();
  await expect(stage(page)).toHaveAttribute('data-phase', 'idle');
});

test('a pasted link to a real meeting opens that meeting’s lobby', async ({ page }) => {
  await startAndJoin(page);
  const code = meetingCodeFrom(page);
  await page.getByRole('button', { name: 'Leave' }).click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'idle');

  await page.getByLabel('Join with a link or code').fill(`https://meetsphere.app/m/${code}`);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/m/${code}$`));
  await expect(stage(page)).toHaveAttribute('data-phase', 'lobby');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/new\s*meeting/i);
});

test('a well-formed code that no one created says so', async ({ page }) => {
  await page.goto('/m/abc-defg-hjk');
  await expect(page.getByText('There’s no meeting with this link.')).toBeVisible();
});

test('a broken meeting link says so', async ({ page }) => {
  await page.goto('/m/not-a-code');
  await expect(page.getByText('This meeting link isn’t valid.')).toBeVisible();
});

test('an address that is no page says so, and leads back to the start', async ({ page }) => {
  await page.goto('/no-such-page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/nothing\s*here/i);
  await page.getByRole('link', { name: 'Back to start' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('button', { name: 'Start a meeting' })).toBeVisible();
});

test('your room keeps the same link', async ({ page }) => {
  await page.goto('/room');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/your\s*room/i);
  const first = meetingCodeFrom(page);
  await page.keyboard.press('Escape');
  await expect(stage(page)).toHaveAttribute('data-phase', 'idle');
  await page.goto('/room');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(meetingCodeFrom(page)).toBe(first);
});
