import { expect, test, type Browser, type Page } from '@playwright/test';
import { PEOPLE } from './fixtures';
import { LANDING, meetingCodeFrom, pointDistanceTo, signUp, stage, startAndJoin } from './helpers';

const tileOf = (page: Page, name: string) => page.locator(`[data-person="${name}"]`);

async function hostAndGuest(browser: Browser) {
  const host = await (await browser.newContext()).newPage();
  await signUp(host, PEOPLE.latin);
  await startAndJoin(host);
  const code = meetingCodeFrom(host);

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/m/${code}`);
  await guest.getByLabel(/your name/i).fill(PEOPLE.cyrillic);
  await guest.keyboard.press('Enter');
  await expect(stage(guest)).toHaveAttribute('data-phase', 'room');
  return { host, guest, code };
}

test('two people see each other’s tiles and names, and both points land', async ({ browser }) => {
  const { host, guest } = await hostAndGuest(browser);

  await expect(tileOf(host, PEOPLE.cyrillic)).toBeVisible();
  await expect(tileOf(guest, PEOPLE.latin)).toBeVisible();
  await expect(host.getByText('You’re the only one here.')).toHaveCount(0);
  await expect.poll(() => pointDistanceTo(host, LANDING)).toBeLessThan(1.5);
  await expect.poll(() => pointDistanceTo(guest, LANDING)).toBeLessThan(1.5);

  await host.close();
  await guest.close();
});

test('turning a camera or mic off shows on the other side', async ({ browser }) => {
  const { host, guest } = await hostAndGuest(browser);
  const guestSeenByHost = tileOf(host, PEOPLE.cyrillic);
  await expect(guestSeenByHost).toHaveAttribute('data-camera', 'on');

  await guest.getByRole('button', { name: /camera on/i }).click();
  await expect(guestSeenByHost).toHaveAttribute('data-camera', 'off');
  await guest.getByRole('button', { name: /mic on/i }).click();
  await expect(guestSeenByHost.getByText('Muted')).toBeVisible();

  await guest.getByRole('button', { name: /camera off/i }).click();
  await expect(guestSeenByHost).toHaveAttribute('data-camera', 'on');

  await host.close();
  await guest.close();
});

test('a camera turned off in the lobby stays off for everyone after joining', async ({ browser }) => {
  const host = await (await browser.newContext()).newPage();
  await signUp(host, PEOPLE.latin);
  await startAndJoin(host);
  const code = meetingCodeFrom(host);

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/m/${code}`);
  await expect(stage(guest)).toHaveAttribute('data-phase', 'lobby');
  await guest.getByRole('button', { name: /camera on/i }).click();
  await guest.getByRole('button', { name: /mic on/i }).click();
  await guest.getByLabel(/your name/i).fill(PEOPLE.oneWord);
  await guest.keyboard.press('Enter');
  await expect(stage(guest)).toHaveAttribute('data-phase', 'room');

  const guestSeenByHost = tileOf(host, PEOPLE.oneWord);
  await expect(guestSeenByHost).toBeVisible();
  await expect(guestSeenByHost).toHaveAttribute('data-camera', 'off');
  await expect(guestSeenByHost.getByText('Muted')).toBeVisible();
  await expect(guest.getByRole('button', { name: /camera off/i })).toBeVisible();

  await host.close();
  await guest.close();
});

test('when someone leaves, their tile goes and the room says you are alone', async ({ browser }) => {
  const { host, guest } = await hostAndGuest(browser);
  await expect(tileOf(host, PEOPLE.cyrillic)).toBeVisible();

  await guest.getByRole('button', { name: 'Leave' }).click();
  await expect(tileOf(host, PEOPLE.cyrillic)).toHaveCount(0);
  await expect(host.getByText('You’re the only one here.')).toBeVisible();
  await expect.poll(() => pointDistanceTo(host, LANDING)).toBeLessThan(1.5);

  await host.close();
  await guest.close();
});

test('joining from a second window takes over from the first, which says why', async ({ browser }) => {
  const context = await browser.newContext();
  const first = await context.newPage();
  await signUp(first, PEOPLE.oneWord);
  await startAndJoin(first);
  const code = meetingCodeFrom(first);

  const second = await context.newPage();
  await second.goto(`/m/${code}`);
  await expect(stage(second)).toHaveAttribute('data-phase', 'lobby');
  await second.keyboard.press('Enter');
  await expect(stage(second)).toHaveAttribute('data-phase', 'room');
  await expect(first.getByText('You joined this meeting from another window, so this one left the call.')).toBeVisible();

  await context.close();
});
