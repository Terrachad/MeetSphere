import { expect, test } from '@playwright/test';
import { signUp } from './helpers';

test('signed out, Home offers a room of your own', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Every account has a room whose link never changes')).toBeVisible();
  await page.getByRole('link', { name: 'Create one' }).click();
  await expect(page).toHaveURL(/\/sign-in\?mode=create$/);
});

test('signed in, Home shows your room, whether anyone is in it, and a link to copy', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await signUp(page);
  const open = page.getByRole('link', { name: 'Open your room' });
  const href = await open.getAttribute('href');
  expect(href).toMatch(/^\/m\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  await expect(page.getByText('Nobody is in it right now.')).toBeVisible();

  await page.getByRole('button', { name: 'Copy the link to your room' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}${href}`);

  // It is the same room as Your room in the menu.
  await page.goto('/room');
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});
