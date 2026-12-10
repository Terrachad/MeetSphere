import { expect, test } from '@playwright/test';
import { signUp, stage } from './helpers';

test.beforeEach(async ({ page }) => {
  await signUp(page);
});

test('a scheduled meeting shows on Home and opens with its own title', async ({ page }) => {
  await expect(page.getByText('Nothing scheduled.')).toBeVisible();
  await page.getByRole('link', { name: 'Schedule a meeting' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/new\s*meeting/i);

  await page.getByLabel('Title').fill('Design review');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/design\s*review/i);
  await page.getByRole('button', { name: /schedule/i }).click();

  await expect(page).toHaveURL(/\/$/);
  const row = page.getByRole('listitem').filter({ hasText: 'Design review' });
  await expect(row).toContainText(/Today|Tomorrow/);
  await row.getByRole('link').click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'lobby');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/design\s*review/i);
});

test('a time that has passed is refused with a reason', async ({ page }) => {
  await page.goto('/schedule');
  await page.getByLabel('Title').fill('Too late');
  await page.getByLabel('Date').fill('2020-01-01');
  await page.getByLabel('Time').fill('10:00');
  await page.getByRole('button', { name: /schedule/i }).click();
  await expect(page.locator('form').getByRole('alert')).toHaveText('That time has already passed.');
});

test('the copy button puts the meeting’s link on the clipboard', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/schedule');
  await page.getByLabel('Title').fill('Weekly sync');
  await page.getByRole('button', { name: /schedule/i }).click();
  await page.getByRole('button', { name: 'Copy the link to Weekly sync' }).click();
  await expect(page.getByText('Copied')).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(new RegExp(`^${baseURL}/m/[a-z]{3}-[a-z]{4}-[a-z]{3}$`));
});

test('signed out, the schedule page asks you to sign in', async ({ browser }) => {
  const stranger = await browser.newPage();
  await stranger.goto('/schedule');
  await expect(stranger).toHaveURL(/\/sign-in\?next=%2Fschedule/);
  await stranger.close();
});
