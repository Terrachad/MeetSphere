import { expect, test, type Browser } from '@playwright/test';
import { PEOPLE } from './fixtures';
import { LANDING, meetingCodeFrom, pointDistanceTo, signUp, stage, startAndJoin } from './helpers';

async function hostAMeeting(browser: Browser) {
  const host = await browser.newPage();
  await signUp(host);
  await startAndJoin(host);
  return { host, code: meetingCodeFrom(host) };
}

test('with only a link, a guest sees their camera first, gives a name, and joins', async ({ browser }) => {
  const { host, code } = await hostAMeeting(browser);
  const guest = await browser.newPage();

  await guest.goto(`/m/${code}`);
  await expect(stage(guest)).toHaveAttribute('data-phase', 'lobby');
  await expect(guest.getByRole('heading', { level: 1 })).toHaveText(/new\s*meeting/i);

  await guest.getByRole('button', { name: /join/i }).click();
  await expect(guest.getByRole('alert').filter({ hasText: 'Add your name to join.' })).toBeVisible();
  await expect(stage(guest)).toHaveAttribute('data-phase', 'lobby');

  await guest.getByLabel(/your name/i).fill(PEOPLE.cyrillic);
  await guest.keyboard.press('Enter');
  await expect(stage(guest)).toHaveAttribute('data-phase', 'room');
  await expect(stage(guest)).toContainText('Олена');
  await expect.poll(() => pointDistanceTo(guest, LANDING)).toBeLessThan(1.5);

  await host.close();
  await guest.close();
});

test('a guest can’t host: Start and Your room ask them to sign in', async ({ browser }) => {
  const { host, code } = await hostAMeeting(browser);
  const guest = await browser.newPage();
  await guest.goto(`/m/${code}`);
  await guest.getByLabel(/your name/i).fill(PEOPLE.oneWord);
  await guest.keyboard.press('Enter');
  await expect(stage(guest)).toHaveAttribute('data-phase', 'room');
  await guest.getByRole('button', { name: 'Leave' }).click();
  await expect(guest).toHaveURL(/\/$/);

  await expect(guest.getByRole('navigation', { name: 'Account' })).toContainText('Sign in');
  await guest.goto('/room');
  await expect(guest).toHaveURL(/\/sign-in\?next=%2Froom/);

  await host.close();
  await guest.close();
});

test('a guest who can’t get in is told so, with a way to try again, never shown an empty room', async ({ browser }) => {
  const { host, code } = await hostAMeeting(browser);
  const guest = await browser.newPage();
  // The guest's temporary account can't be made: as when too many people join from one address at once.
  await guest.route('**/api/auth/sign-in/anonymous', (route) => route.fulfill({ status: 429, body: '{}' }));
  await guest.goto(`/m/${code}`);
  await expect(stage(guest)).toHaveAttribute('data-phase', 'lobby');
  await guest.getByLabel(/your name/i).fill(PEOPLE.cyrillic);
  await guest.keyboard.press('Enter');

  await expect(guest.getByRole('heading', { level: 1 })).toHaveText(/couldn.t\s*connect/i, { timeout: 15_000 });
  await expect(guest.getByText('You’re the only one here.')).toHaveCount(0);
  await guest.unroute('**/api/auth/sign-in/anonymous');
  await guest.getByRole('button', { name: 'Try again' }).click();
  await expect(stage(guest)).toHaveAttribute('data-phase', 'lobby');

  await host.close();
  await guest.close();
});

test('the daily job that deletes unused guests and old counts answers, and says nothing', async ({ request }) => {
  const answer = await request.get('/api/sweep');
  expect(answer.status()).toBe(204);
  expect(await answer.text()).toBe('');
});
