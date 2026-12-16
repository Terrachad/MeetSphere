import { expect, test } from '@playwright/test';
import { PEOPLE, TEST_PASSWORD } from './fixtures';
import { LANDING, meetingCodeFrom, pointDistanceTo, signUp, stage, startAndJoin } from './helpers';

test('signed out, Start opens a meeting to try: a name, and you are in, no account asked', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('no account is needed')).toBeVisible();
  await page.getByRole('button', { name: /start a meeting/i }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/new\s*meeting/i, { timeout: 15_000 });
  await expect(page).toHaveURL(/\/m\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  await page.getByRole('button', { name: /^join/i }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Add your name to join.' })).toBeVisible();
  await page.getByLabel(/your name/i).fill(PEOPLE.cyrillic);
  await page.keyboard.press('Enter');
  await expect(stage(page)).toHaveAttribute('data-phase', 'room');
  await expect(stage(page)).toContainText('Олена');

  // Keeping things takes an account: Home still offers Sign in, and Your room asks for it.
  await page.getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('navigation', { name: 'Account' }).getByRole('link', { name: 'Sign in' })).toBeVisible();
  await page.goto('/room');
  await expect(page).toHaveURL(/\/sign-in/);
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

test('your account: a new name, a new password, signing out, and deleting it for good', async ({ page }) => {
  const { email } = await signUp(page);
  const band = page.getByRole('navigation', { name: 'Account' });

  // A phone has no room for the name, so Account opens the same page.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(band.getByRole('link', { name: 'Account' })).toBeVisible();
  await expect(band.getByRole('button', { name: 'Sign out' })).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(band.getByRole('link', { name: 'Account' })).toBeHidden();

  await band.getByRole('link', { name: PEOPLE.latin }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/your\s*account/i);
  await expect(page.getByText(`Signed in as ${email}.`)).toBeVisible();

  const name = page.getByRole('region', { name: 'Name' });
  await name.getByLabel('Name').fill(PEOPLE.cyrillic);
  await name.getByRole('button', { name: 'Save name' }).click();
  await expect(name.getByRole('status')).toHaveText('Saved.');
  await expect(band.getByRole('link', { name: PEOPLE.cyrillic })).toBeVisible();

  const password = page.getByRole('region', { name: 'Password' });
  await password.getByLabel('Current password').fill(`${TEST_PASSWORD}-wrong`);
  await password.getByLabel(/new password/i).fill(`${TEST_PASSWORD}-new`);
  await password.getByRole('button', { name: 'Change password' }).click();
  await expect(password.getByRole('status')).toHaveText('The current password isn’t right.');
  await password.getByLabel('Current password').fill(TEST_PASSWORD);
  await password.getByRole('button', { name: 'Change password' }).click();
  await expect(password.getByRole('status')).toHaveText('Changed. You’re signed out everywhere else.');

  await page.getByRole('region', { name: 'Signed in' }).getByRole('button', { name: 'Sign out here' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(band.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/password/i).fill(`${TEST_PASSWORD}-new`);
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(band).toContainText(PEOPLE.cyrillic);

  // Deleting takes the password and a second click, then the account is gone.
  await page.goto('/settings');
  const remove = page.getByRole('region', { name: 'Delete the account' });
  await remove.getByLabel(/your password/i).fill(`${TEST_PASSWORD}-new`);
  await remove.getByRole('button', { name: 'Delete account' }).click();
  await remove.getByRole('button', { name: 'Click again to delete it' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(band.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/password/i).fill(`${TEST_PASSWORD}-new`);
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page.locator('form').getByRole('alert')).toHaveText('That email and password don’t match.');
});
