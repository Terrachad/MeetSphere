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
  await row.getByRole('link').first().click();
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

test('a scheduled meeting goes into a calendar, through Google or as a calendar file', async ({ page, baseURL }) => {
  await page.goto('/schedule');
  await page.getByLabel('Title').fill('Design review');
  await page.getByRole('button', { name: /schedule/i }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.getByRole('button', { name: 'Add Design review to a calendar' }).click();
  const menu = page.getByRole('group', { name: 'Add Design review to a calendar' });
  const google = new URL((await menu.getByRole('link', { name: 'Google Calendar' }).getAttribute('href'))!);
  expect(google.hostname).toBe('calendar.google.com');
  expect(google.searchParams.get('text')).toBe('Design review');
  expect(google.searchParams.get('details')).toMatch(new RegExp(`^Join: ${baseURL}/m/[a-z]{3}-[a-z]{4}-[a-z]{3}$`));

  const file = await page.request.get((await menu.getByRole('link', { name: 'Calendar file (.ics)' }).getAttribute('href'))!);
  expect(file.headers()['content-type']).toContain('text/calendar');
  expect(await file.text()).toContain('SUMMARY:Design review');

  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
});

test('a meeting that isn’t scheduled has no calendar file', async ({ page }) => {
  await page.goto('/room');
  const code = new URL(page.url()).pathname.split('/').pop();
  expect((await page.request.get(`/m/${code}/invite`)).status()).toBe(404);
  expect((await page.request.get('/m/not-a-code/invite')).status()).toBe(404);
});

test('its host can change a scheduled meeting under the same link, or cancel it for everyone', async ({ page }) => {
  await page.goto('/schedule');
  await page.getByLabel('Title').fill('Weekly sync');
  await page.getByRole('button', { name: /schedule/i }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.getByRole('link', { name: 'Change or cancel Weekly sync' }).click();
  await expect(page).toHaveURL(/\/schedule\?code=/);
  const code = new URL(page.url()).searchParams.get('code')!;
  await expect(page.getByLabel('Title')).toHaveValue('Weekly sync');
  await page.getByLabel('Title').fill('Design review');
  await page.getByLabel('Time').fill('23:30');
  await page.getByRole('button', { name: /save/i }).click();
  await expect(page).toHaveURL(/\/$/);
  const row = page.getByRole('listitem').filter({ hasText: 'Design review' });
  await expect(row).toContainText('23:30');
  await expect(page.getByText('Weekly sync')).toHaveCount(0);

  await page.getByRole('link', { name: 'Change or cancel Design review' }).click();
  await page.getByRole('button', { name: 'Cancel the meeting' }).click();
  await page.getByRole('button', { name: 'Click again to cancel it' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText('Nothing scheduled.')).toBeVisible();
  await page.goto(`/m/${code}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/no\s*such\s*meeting/i);
});

test('every meeting can be reached, however many, on a computer and on a phone', async ({ page }) => {
  test.setTimeout(120_000);
  for (let k = 1; k <= 9; k++) {
    await page.goto('/schedule');
    await page.getByLabel('Title').fill(`Weekly sync ${k}`);
    await page.getByRole('button', { name: /schedule/i }).click();
    await expect(page).toHaveURL(/\/$/);
  }
  for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 360, height: 640 }]) {
    await page.setViewportSize(viewport);
    const list = page.getByRole('list', { name: 'Coming up' });
    await expect(list.getByRole('listitem')).toHaveCount(9);
    // The list stays in its column, clear of the join field and Focus below it, and scrolls to its last row.
    const [listBox, foot] = await Promise.all([list.boundingBox(), page.getByText('Join with a link or code').boundingBox()]);
    expect(listBox!.y + listBox!.height).toBeLessThan(foot!.y);
    const last = list.getByRole('listitem').filter({ hasText: 'Weekly sync 9' }).getByRole('link').first();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    await last.click();
    await expect(page).toHaveURL(/\/m\//);
    await page.keyboard.press('Escape');
    await page.goto('/');
  }
});

test('a menu takes the keyboard when it opens, and Esc gives it back to its button', async ({ page }) => {
  await page.goto('/schedule');
  await page.getByLabel('Title').fill('Design review');
  await page.getByRole('button', { name: /schedule/i }).click();
  await expect(page).toHaveURL(/\/$/);
  const calendar = page.getByRole('button', { name: 'Add Design review to a calendar' });
  await calendar.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('link', { name: 'Google Calendar' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('link', { name: 'Google Calendar' })).toHaveCount(0);
  await expect(calendar).toBeFocused();
});
