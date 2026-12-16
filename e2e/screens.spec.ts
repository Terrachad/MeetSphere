import { expect, test } from '@playwright/test';
import { signUp, stage } from './helpers';
import { sweep } from './screen-checks';

// Every screen outside a call, at every width: nothing on two lines, nothing off the edge, nothing too small to
// press on a phone. Calls have their own sweep in calls.spec.ts.
test('every page holds at every width, signed out and signed in', async ({ page }) => {
  test.setTimeout(240_000);
  const found: string[] = [];
  // Nothing thrown or logged as an error along the way: a broken page can look fine for a while.
  page.on('pageerror', (error) => found.push(`page error: ${String(error).slice(0, 200)}`));
  page.on('console', (message) => {
    const text = message.text();
    // The not-found pages answer 404 on purpose.
    if (message.type() === 'error' && !/status of 404/.test(text)) found.push(`console error: ${text.slice(0, 200)}`);
  });
  for (const [path, screen] of [
    ['/', 'home, signed out'],
    ['/sign-in', 'sign in'],
    ['/sign-in?mode=create', 'make an account'],
    ['/this-page-is-not-here', 'not found'],
    ['/m/zzz-zzzz-zzz', 'no such meeting'],
    ['/privacy', 'what we keep, signed out'],
  ] as const) {
    await page.goto(path);
    found.push(...(await sweep(page, screen)));
  }

  await page.setViewportSize({ width: 1891, height: 884 });
  await signUp(page, 'Олена Шевченко-Коваленко');
  await page.goto('/schedule');
  await page.getByLabel('Title').fill('Quarterly planning with the whole design team');
  await page.getByRole('button', { name: /schedule/i }).click();
  await expect(page).toHaveURL(/\/$/);
  for (const [path, screen] of [
    ['/', 'home'],
    ['/schedule', 'schedule'],
    ['/recordings', 'recordings'],
    ['/settings', 'your account'],
    ['/privacy', 'what we keep'],
  ] as const) {
    await page.goto(path);
    found.push(...(await sweep(page, screen)));
  }
  await page.goto('/');
  await page.getByRole('link', { name: /change or cancel/i }).click();
  found.push(...(await sweep(page, 'change a meeting')));

  await page.goto('/');
  await page.getByRole('button', { name: /start a meeting/i }).click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'lobby');
  found.push(...(await sweep(page, 'lobby')));

  expect(found).toEqual([]);
});
