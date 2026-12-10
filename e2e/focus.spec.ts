import { expect, test } from '@playwright/test';

test('Focus is on by default, and switching it off brings colour to every page after', async ({ page }) => {
  await page.goto('/');
  const root = page.locator('html');
  const focus = page.getByRole('switch', { name: /focus/i });
  await expect(focus).toHaveAttribute('aria-checked', 'true');
  await expect(root).toHaveAttribute('data-focus', 'on');

  await focus.click();
  await expect(focus).toHaveAttribute('aria-checked', 'false');
  await expect(root).toHaveAttribute('data-focus', 'off');

  await page.goto('/sign-in');
  await expect(root).toHaveAttribute('data-focus', 'off');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundImage)).toContain('gradient');

  await page.goto('/');
  await page.getByRole('switch', { name: /focus/i }).click();
  await expect(root).toHaveAttribute('data-focus', 'on');
});
