import { expect, test } from '@playwright/test';
import { PEOPLE, TEST_PASSWORD } from './fixtures';
import { LANDING, meetingCodeFrom, pointDistanceTo, signUp, stage, startAndJoin } from './helpers';

test('signed out, Start asks you to sign in first', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /start a meeting/i }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/sign\s*in/i);
});

test('creating an account sets your name live, the way a meeting will show it', async ({ page }) => {
  await page.goto('/sign-in?mode=create');
  await page.getByLabel(/your name/i).fill(PEOPLE.cyrillic);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Олена\s*Шевченко/);
});

test('a wrong password is answered plainly', async ({ page }) => {
  const { email } = await signUp(page);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/password/i).fill(`${TEST_PASSWORD}-wrong`);
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page.locator('form').getByRole('alert')).toHaveText('That email and password don’t match.');
});

test('from a meeting’s lobby, signing in comes back to that meeting', async ({ page, browser }) => {
  await signUp(page);
  await startAndJoin(page);
  const code = meetingCodeFrom(page);

  const visitor = await browser.newPage();
  await visitor.goto(`/m/${code}`);
  await expect(stage(visitor)).toHaveAttribute('data-phase', 'lobby');
  await visitor.getByRole('link', { name: 'Sign in' }).click();
  await expect(visitor).toHaveURL(/\/sign-in\?next=/);
  await expect(stage(visitor)).toHaveAttribute('data-phase', 'idle');
  await visitor.getByRole('link', { name: 'Create an account' }).click();
  await visitor.getByLabel(/your name/i).fill(PEOPLE.oneWord);
  await visitor.getByLabel('Email').fill(`member-${Date.now()}@meetsphere.test`);
  await visitor.getByLabel(/password/i).fill(TEST_PASSWORD);
  await visitor.getByRole('button', { name: /create/i }).click();
  await expect(visitor).toHaveURL(new RegExp(`/m/${code}$`));
  await expect(stage(visitor)).toHaveAttribute('data-phase', 'lobby');
  await expect(visitor.getByLabel(/your name/i)).toHaveCount(0);
  await visitor.close();
});

for (const [kind, name] of Object.entries(PEOPLE)) {
  test(`a ${kind} name fits your tile and the point still lands after it`, async ({ page }) => {
    await signUp(page, name);
    await startAndJoin(page);
    await expect.poll(() => pointDistanceTo(page, LANDING)).toBeLessThan(1.5);
    const fits = await page.evaluate(() => {
      const frame = document.querySelector('div[data-phase]')!.getBoundingClientRect();
      const tag = document.querySelector('div[data-phase] [data-landing]')!.closest('p')!.getBoundingClientRect();
      return tag.left >= frame.left && tag.right <= frame.right && tag.bottom <= frame.bottom;
    });
    expect(fits).toBe(true);
  });
}
