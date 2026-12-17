import { expect, test, type Browser, type Page } from '@playwright/test';
import { PEOPLE, TEST_PASSWORD } from './fixtures';
import { LANDING, meetingCodeFrom, pointDistanceTo, roomProblems, signUp, stage, startAndJoin } from './helpers';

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
  await expect(guestSeenByHost.getByRole('img', { name: 'Muted' })).toBeVisible();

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
  await expect(guestSeenByHost.getByRole('img', { name: 'Muted' })).toBeVisible();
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

test('the host can mute someone, and they are told', async ({ browser }) => {
  const { host, guest } = await hostAndGuest(browser);
  const guestTile = tileOf(host, PEOPLE.cyrillic);
  await guestTile.hover();
  await guestTile.getByRole('button', { name: 'Mute' }).click();

  await expect(guestTile.getByRole('img', { name: 'Muted' })).toBeVisible();
  await expect(guest.getByRole('button', { name: /mic off/i })).toBeVisible();
  await expect(guest.getByText('The host muted your mic.')).toBeVisible();
  await guest.getByRole('button', { name: /mic off/i }).click();
  await expect(guest.getByText('The host muted your mic.')).toHaveCount(0);

  await host.close();
  await guest.close();
});

test('the host can remove someone from the call', async ({ browser }) => {
  const { host, guest } = await hostAndGuest(browser);
  const guestTile = tileOf(host, PEOPLE.cyrillic);
  await guestTile.hover();
  await guestTile.getByRole('button', { name: 'Remove' }).click();

  await expect(guest.getByText('The host removed you from the call.')).toBeVisible();
  await expect(guestTile).toHaveCount(0);

  // Coming straight back doesn't work.
  await guest.reload();
  await expect(stage(guest)).toHaveAttribute('data-phase', 'lobby');
  await guest.keyboard.press('Enter');
  await expect(guest.getByText('The host didn’t let you in.')).toBeVisible();
  await expect(guestTile).toHaveCount(0);

  await host.close();
  await guest.close();
});

test('ending the meeting for everyone takes a second click, then the host goes home', async ({ browser }) => {
  const { host, guest } = await hostAndGuest(browser);
  await expect(tileOf(host, PEOPLE.cyrillic)).toBeVisible();
  await guest.getByRole('button', { name: 'React' }).click();
  await guest.getByRole('button', { name: 'Raise hand' }).click();
  await host.getByRole('button', { name: 'Host' }).click();
  await host.getByRole('button', { name: 'End meeting for everyone' }).click();
  await expect(guest.getByText('The host ended the meeting.')).toHaveCount(0);
  await host.getByRole('button', { name: 'Click again to end it for everyone' }).click();

  await expect(guest.getByText('The host ended the meeting.')).toBeVisible();
  await expect(stage(host)).toHaveAttribute('data-phase', 'idle');
  await expect(host).toHaveURL(/\/$/);

  // The call is over for the guest: a page says so, their camera goes off with the room, and nothing of the
  // call stays.
  await expect(guest.getByRole('heading', { level: 1 })).toHaveText(/meeting\s*ended/i);
  const cameraLive = () =>
    guest.evaluate(() =>
      [...document.querySelectorAll('video')].some((video) =>
        (video.srcObject as MediaStream | null)?.getVideoTracks().some((track) => track.readyState === 'live'),
      ),
    );
  await expect.poll(cameraLive).toBe(false);
  await expect(guest.getByText('Hand raised')).toHaveCount(0);
  await expect(guest.getByRole('button', { name: 'Record' })).toHaveCount(0);
  await expect(guest.getByRole('link', { name: 'Back to start' })).toBeVisible();

  await host.close();
  await guest.close();
});

test('only the host gets host controls', async ({ browser }) => {
  const { host, guest } = await hostAndGuest(browser);
  const hostSeenByGuest = tileOf(guest, PEOPLE.latin);
  await hostSeenByGuest.hover();
  await expect(hostSeenByGuest.getByRole('button', { name: /^(mute|remove)$/i })).toHaveCount(0);
  await expect(hostSeenByGuest.getByRole('button', { name: 'Pin' })).toBeVisible();
  await expect(guest.getByRole('button', { name: 'Host' })).toHaveCount(0);

  await host.close();
  await guest.close();
});

test('a shared screen takes the main space for everyone, and stopping gives it back', async ({ browser }) => {
  const { host, guest } = await hostAndGuest(browser);
  // Headless Chrome has no screen picker, so the test hands over a drawn canvas as the "screen".
  await guest.evaluate(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 });
      const context = canvas.getContext('2d')!;
      setInterval(() => {
        context.fillStyle = '#333';
        context.fillRect(0, 0, 1280, 720);
      }, 100);
      return canvas.captureStream(10);
    };
  });

  await guest.getByRole('button', { name: 'Share screen' }).click();
  await expect(guest.getByText('Your screen')).toBeVisible();
  await expect(host.getByText(`${PEOPLE.cyrillic}’s screen`)).toBeVisible();
  await expect.poll(() => pointDistanceTo(host, LANDING)).toBeLessThan(1.5);

  // The screen can go full screen on its own, to read small text, and come back.
  const screen = host.getByRole('figure');
  await screen.hover();
  await screen.getByRole('button', { name: 'Full screen' }).click();
  await expect.poll(() => host.evaluate(() => document.fullscreenElement?.tagName)).toBe('FIGURE');
  await screen.getByRole('button', { name: 'Exit full screen' }).click();
  await expect.poll(() => host.evaluate(() => document.fullscreenElement)).toBeNull();

  await guest.getByRole('button', { name: 'Stop sharing' }).click();
  await expect(host.getByText(`${PEOPLE.cyrillic}’s screen`)).toHaveCount(0);
  await expect.poll(() => pointDistanceTo(host, LANDING)).toBeLessThan(1.5);

  await host.close();
  await guest.close();
});

test('the host records everyone, and everyone is told, including people who join later', async ({ browser }) => {
  const { host, guest, code } = await hostAndGuest(browser);
  await expect(tileOf(host, PEOPLE.cyrillic)).toBeVisible();
  await expect(guest.getByRole('button', { name: 'Record' })).toHaveCount(0);

  await host.getByRole('button', { name: 'Record' }).click();
  await expect(guest.getByText(`${PEOPLE.latin} is recording`)).toBeVisible();

  const late = await (await browser.newContext()).newPage();
  await late.goto(`/m/${code}`);
  await late.getByLabel(/your name/i).fill(PEOPLE.oneWord);
  await late.keyboard.press('Enter');
  await expect(late.getByText(`${PEOPLE.latin} is recording`)).toBeVisible();

  await host.waitForTimeout(2000);
  await host.getByRole('button', { name: /stop recording/i }).click();
  await expect(guest.getByText(`${PEOPLE.latin} is recording`)).toHaveCount(0);
  await expect(host.getByText(/Saved to your recordings\.|saved to this computer/)).toBeVisible({ timeout: 30_000 });

  // Leave nothing behind in the bucket.
  if (await host.getByText('Saved to your recordings.').count()) {
    await host.goto('/recordings');
    const row = host.locator('[data-recording]').first();
    await row.getByRole('button', { name: 'Delete' }).click();
    await row.getByRole('button', { name: 'Click again to delete' }).click();
    await expect(host.locator('[data-recording]')).toHaveCount(0);
  }

  await host.close();
  await guest.close();
  await late.close();
});

test('a recording started alone stops when someone joins, unless you host', async ({ browser }) => {
  const { host, guest, code } = await hostAndGuest(browser);
  await host.getByRole('button', { name: 'Leave' }).click();
  await expect(guest.getByText('You’re the only one here.')).toBeVisible();

  await guest.getByRole('button', { name: 'Record' }).click();
  await expect(guest.getByRole('button', { name: /stop recording/i })).toBeVisible();

  await host.goto(`/m/${code}`);
  await expect(stage(host)).toHaveAttribute('data-phase', 'lobby');
  await host.getByRole('button', { name: /join/i }).click();
  await expect(tileOf(guest, PEOPLE.latin)).toBeVisible();
  await expect(guest.getByText(/Recording stopped when someone joined/)).toBeVisible();
  await expect(guest.getByRole('button', { name: 'Record' })).toHaveCount(0);
  await expect(host.getByText(`${PEOPLE.cyrillic} is recording`)).toHaveCount(0);

  await host.close();
  await guest.close();
});

test('a reaction rises on everyone’s screen, and a raised hand shows on your tile until you lower it', async ({ browser }) => {
  const { host, guest } = await hostAndGuest(browser);
  await expect(tileOf(host, PEOPLE.cyrillic)).toBeVisible();

  await host.getByRole('button', { name: 'React' }).click();
  await host.keyboard.press('Escape');
  await expect(host.getByRole('group', { name: 'Reactions' })).toHaveCount(0);
  await expect(stage(host)).toHaveAttribute('data-phase', 'room');

  // A phone resizes the page as its keyboard or address bar moves; the tray stays open above its button.
  await host.getByRole('button', { name: 'React' }).click();
  await host.setViewportSize({ width: 1891, height: 700 });
  const tray = host.getByRole('group', { name: 'Reactions' });
  await expect(tray).toBeVisible();
  const [trayBox, buttonBox] = await Promise.all([tray.boundingBox(), host.getByRole('button', { name: 'React' }).boundingBox()]);
  expect(trayBox!.y + trayBox!.height).toBeLessThanOrEqual(buttonBox!.y);
  await host.setViewportSize({ width: 1891, height: 884 });
  await host.getByRole('button', { name: 'Applause' }).click();
  await expect(host.locator('[data-reaction-from="you"]', { hasText: '👏' })).toBeAttached();
  await expect(guest.locator('[data-reaction-from]', { hasText: '👏' })).toBeAttached();
  await expect(guest.locator('[data-reaction-from]')).toHaveCount(0, { timeout: 4000 });

  await guest.getByRole('button', { name: 'React' }).click();
  await guest.getByRole('button', { name: 'Raise hand' }).click();
  await expect(tileOf(host, PEOPLE.cyrillic).getByText('Hand raised')).toBeVisible();
  await expect(guest.getByRole('button', { name: 'Hand raised' })).toBeVisible();

  await guest.getByRole('button', { name: 'Hand raised' }).click();
  await guest.getByRole('button', { name: 'Lower hand' }).click();
  await expect(tileOf(host, PEOPLE.cyrillic).getByText('Hand raised')).toHaveCount(0);

  await host.close();
  await guest.close();
});

const widthOf = async (page: Page, name: string) => (await tileOf(page, name).boundingBox())?.width ?? 0;

async function aThirdPerson(browser: Browser, code: string, name: string, { muted = false, getsIn = true } = {}) {
  const page = await (await browser.newContext()).newPage();
  await page.goto(`/m/${code}`);
  await expect(stage(page)).toHaveAttribute('data-phase', 'lobby');
  if (muted) await page.getByRole('button', { name: /mic on/i }).click();
  await page.getByLabel(/your name/i).fill(name);
  await page.keyboard.press('Enter');
  // A third or fourth browser in one machine joins more slowly.
  if (getsIn) await expect(stage(page)).toHaveAttribute('data-phase', 'room', { timeout: 30_000 });
  return page;
}

test('pinning someone gives them the big frame on your screen only, and unpinning gives it back', async ({ browser }) => {
  const { host, guest, code } = await hostAndGuest(browser);
  const mei = await aThirdPerson(browser, code, PEOPLE.oneWord);
  await expect(tileOf(host, PEOPLE.oneWord)).toBeVisible();

  await tileOf(host, PEOPLE.oneWord).hover();
  await tileOf(host, PEOPLE.oneWord).getByRole('button', { name: 'Pin' }).click();
  await expect.poll(async () => (await widthOf(host, PEOPLE.oneWord)) / (await widthOf(host, PEOPLE.cyrillic))).toBeGreaterThan(2);
  // Nobody else's room changes.
  await expect.poll(async () => (await widthOf(guest, PEOPLE.oneWord)) / (await widthOf(guest, PEOPLE.latin))).toBeCloseTo(1, 1);

  await tileOf(host, PEOPLE.oneWord).getByRole('button', { name: 'Unpin' }).click();
  await expect.poll(async () => (await widthOf(host, PEOPLE.oneWord)) / (await widthOf(host, PEOPLE.cyrillic))).toBeCloseTo(1, 1);

  for (const page of [host, guest, mei]) await page.close();
});

test('speaker view gives the big frame to whoever is talking', async ({ browser }) => {
  const { host, guest, code } = await hostAndGuest(browser);
  // Chrome's stand-in microphone plays a tone, so the guest is talking; Mei is muted.
  const mei = await aThirdPerson(browser, code, PEOPLE.oneWord, { muted: true });
  await expect(tileOf(host, PEOPLE.oneWord)).toBeVisible();

  await host.getByRole('button', { name: 'Layout' }).click();
  await host.getByRole('radio', { name: 'Speaker' }).click();
  await expect(host.getByRole('radio', { name: 'Speaker' })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(async () => (await widthOf(host, PEOPLE.cyrillic)) / (await widthOf(host, PEOPLE.oneWord)), { timeout: 20_000 }).toBeGreaterThan(2);

  await host.getByRole('radio', { name: 'Auto' }).click();
  await expect.poll(async () => (await widthOf(host, PEOPLE.cyrillic)) / (await widthOf(host, PEOPLE.oneWord))).toBeCloseTo(1, 1);

  for (const page of [host, guest, mei]) await page.close();
});

test('chat reaches everyone in the call, counts what you haven’t read, and turns addresses into links', async ({ browser }) => {
  const { host, guest } = await hostAndGuest(browser);
  await expect(tileOf(host, PEOPLE.cyrillic)).toBeVisible();

  await host.getByRole('button', { name: 'Chat', exact: true }).click();
  const hostChat = host.getByRole('complementary', { name: 'Chat' });
  await hostChat.getByRole('textbox', { name: 'Message everyone' }).fill('Notes are here: https://example.com/notes.');
  await host.keyboard.press('Enter');
  await expect(hostChat.getByText('Notes are here:')).toBeVisible();

  await expect(guest.getByRole('button', { name: 'Chat, 1 unread' })).toBeVisible();
  await guest.getByRole('button', { name: 'Chat, 1 unread' }).click();
  const guestChat = guest.getByRole('complementary', { name: 'Chat' });
  const link = guestChat.getByRole('link', { name: 'https://example.com/notes' });
  await expect(link).toHaveAttribute('href', 'https://example.com/notes');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(guestChat.getByText(PEOPLE.latin)).toBeVisible();

  await guestChat.getByRole('textbox', { name: 'Message everyone' }).fill('Дякую!');
  await guestChat.getByRole('button', { name: 'Send' }).click();
  await expect(hostChat.getByText('Дякую!')).toBeVisible();
  await expect(host.getByRole('button', { name: 'Chat', exact: true })).toHaveAttribute('aria-expanded', 'true');

  await host.keyboard.press('Escape');
  await expect(hostChat).toHaveCount(0);

  await host.close();
  await guest.close();
});

test('hands show the order they went up, and the host can lower every hand and mute everyone at once', async ({ browser }) => {
  const { host, guest, code } = await hostAndGuest(browser);
  const mei = await aThirdPerson(browser, code, PEOPLE.oneWord);
  await expect(tileOf(host, PEOPLE.oneWord)).toBeVisible();

  for (const page of [guest, mei]) {
    await page.getByRole('button', { name: 'React' }).click();
    await page.getByRole('button', { name: 'Raise hand' }).click();
    await expect(tileOf(host, page === guest ? PEOPLE.cyrillic : PEOPLE.oneWord).getByText('Hand raised')).toBeVisible();
  }
  await expect(tileOf(host, PEOPLE.cyrillic).getByText('Hand raised · 1')).toBeVisible();
  await expect(tileOf(host, PEOPLE.oneWord).getByText('Hand raised · 2')).toBeVisible();
  await expect(guest.getByRole('button', { name: 'Lower all hands' })).toHaveCount(0);

  await host.getByRole('button', { name: 'Host' }).click();
  await host.getByRole('button', { name: 'Lower all hands' }).click();
  await expect(host.getByText(/Hand raised/)).toHaveCount(0);
  await expect(guest.getByRole('button', { name: 'React' })).toBeVisible();
  await expect(mei.getByRole('button', { name: 'React' })).toBeVisible();

  await expect(guest.getByRole('button', { name: 'Host' })).toHaveCount(0);
  await host.getByRole('button', { name: 'Mute everyone' }).click();
  await expect(tileOf(host, PEOPLE.cyrillic).getByRole('img', { name: 'Muted' })).toBeVisible();
  await expect(tileOf(host, PEOPLE.oneWord).getByRole('img', { name: 'Muted' })).toBeVisible();
  await expect(guest.getByText('The host muted your mic.')).toBeVisible();
  await expect(host.getByRole('button', { name: /mic on/i })).toBeVisible();

  for (const page of [host, guest, mei]) await page.close();
});

test('with ask to join on, people wait in the room until the host lets them in, or refuses', async ({ browser }) => {
  const host = await (await browser.newContext()).newPage();
  await signUp(host, PEOPLE.latin);
  await startAndJoin(host);
  const code = meetingCodeFrom(host);
  await host.getByRole('button', { name: 'Host' }).click();
  await host.getByRole('switch', { name: /ask to join/i }).click();
  await expect(host.getByRole('switch', { name: /ask to join/i })).toHaveAttribute('aria-checked', 'true');
  await host.keyboard.press('Escape');

  const guest = await aThirdPerson(browser, code, PEOPLE.cyrillic);
  await expect(guest.getByText('Waiting for the host to let you in.')).toBeVisible();
  // Not live yet, so the point stays home.
  expect(await pointDistanceTo(guest, LANDING)).toBeGreaterThan(40);
  const knocks = host.getByRole('region', { name: 'Asking to join' });
  await expect(knocks).toContainText(`${PEOPLE.cyrillic} wants to join`);
  await expect(tileOf(host, PEOPLE.cyrillic)).toHaveCount(0);

  await knocks.getByRole('button', { name: 'Let in' }).click();
  await expect(tileOf(host, PEOPLE.cyrillic)).toBeVisible();
  await expect(tileOf(guest, PEOPLE.latin)).toBeVisible();
  await expect.poll(() => pointDistanceTo(guest, LANDING)).toBeLessThan(1.5);

  const mei = await aThirdPerson(browser, code, PEOPLE.oneWord);
  await expect(knocks).toContainText(`${PEOPLE.oneWord} wants to join`);
  await knocks.getByRole('button', { name: 'Refuse' }).click();
  await expect(mei.getByText('The host didn’t let you in.')).toBeVisible();
  await expect(tileOf(host, PEOPLE.oneWord)).toHaveCount(0);

  for (const page of [host, guest, mei]) await page.close();
});

test('a locked meeting keeps everyone new out, but not the people already in', async ({ browser }) => {
  const { host, guest, code } = await hostAndGuest(browser);
  await host.getByRole('button', { name: 'Host' }).click();
  await host.getByRole('switch', { name: /lock meeting/i }).click();
  await expect(host.getByRole('switch', { name: /lock meeting/i })).toHaveAttribute('aria-checked', 'true');

  const late = await aThirdPerson(browser, code, PEOPLE.oneWord, { getsIn: false });
  await expect(late.getByRole('heading', { level: 1 })).toHaveText(/meeting\s*locked/i, { timeout: 30_000 });
  await expect(late.getByText('The host has locked this meeting.')).toBeVisible();
  await expect(tileOf(host, PEOPLE.oneWord)).toHaveCount(0);
  await expect(tileOf(host, PEOPLE.cyrillic)).toBeVisible();

  // Once everyone has left, the host's next call starts unlocked.
  await guest.getByRole('button', { name: 'Leave' }).click();
  await host.getByRole('button', { name: 'Leave' }).click();
  await expect(stage(host)).toHaveAttribute('data-phase', 'idle');
  await host.goto(`/m/${code}`);
  await expect(stage(host)).toHaveAttribute('data-phase', 'lobby');
  await host.keyboard.press('Enter');
  await expect(host.getByRole('button', { name: 'React' })).toBeVisible();
  await host.getByRole('button', { name: 'Host' }).click();
  await expect(host.getByRole('switch', { name: /lock meeting/i })).toHaveAttribute('aria-checked', 'false');
  await late.reload();
  await expect(stage(late)).toHaveAttribute('data-phase', 'lobby');
  await late.keyboard.press('Enter');
  await expect(tileOf(host, PEOPLE.oneWord)).toBeVisible();

  for (const page of [host, guest, late]) await page.close();
});

test('the people list shows everyone, and only the host gets mute and remove in it', async ({ browser }) => {
  const { host, guest } = await hostAndGuest(browser);
  await host.getByRole('button', { name: /^People/ }).click();
  const list = host.getByRole('complementary', { name: 'People' });
  await expect(list.getByText('2', { exact: true })).toBeVisible();
  const guestRow = list.locator(`[data-person="${PEOPLE.cyrillic}"]`);
  await expect(guestRow).toBeVisible();
  await guestRow.getByRole('button', { name: 'Mute' }).click();
  await expect(guestRow.getByText('Muted')).toBeVisible();
  await expect(guest.getByText('The host muted your mic.')).toBeVisible();

  await guest.getByRole('button', { name: /^People/ }).click();
  const theirs = guest.getByRole('complementary', { name: 'People' });
  await expect(theirs.locator(`[data-person="${PEOPLE.latin}"]`)).toBeVisible();
  await expect(theirs.getByRole('button', { name: 'Remove' })).toHaveCount(0);

  // The chat takes the same place, so opening it closes the list.
  await host.getByRole('button', { name: /^Chat/ }).click();
  await expect(list).toHaveCount(0);

  await host.close();
  await guest.close();
});

type Floating = Window & { documentPictureInPicture?: { window: Window | null } };

test('pop out floats the call in a small window, whose mic switch works', async ({ browser }) => {
  const { host, guest } = await hostAndGuest(browser);
  await expect(tileOf(host, PEOPLE.cyrillic)).toBeVisible();
  const more = host.getByRole('button', { name: 'More' });
  await more.click();
  const popOut = host.getByRole('button', { name: 'Pop out' });
  test.skip((await popOut.count()) === 0, 'This browser has no picture-in-picture for pages');

  await popOut.click();
  await expect(popOut).toHaveAttribute('aria-pressed', 'true');
  const floatingText = () => host.evaluate(() => (window as Floating).documentPictureInPicture?.window?.document.body.innerText ?? '');
  await expect.poll(floatingText).toMatch(/олена/i);

  await host.evaluate(() =>
    (window as Floating).documentPictureInPicture?.window?.document.querySelector<HTMLButtonElement>('button[title^="Mic"]')?.click(),
  );
  await expect(host.getByRole('button', { name: /mic off/i })).toBeVisible();
  await expect(tileOf(guest, PEOPLE.latin).getByRole('img', { name: 'Muted' })).toBeVisible();

  if (!(await popOut.isVisible())) await more.click();
  await popOut.click();
  await expect(popOut).toHaveAttribute('aria-pressed', 'false');

  await host.close();
  await guest.close();
});

test('blurring the background works in the lobby and on and off mid-call, and the other side keeps a moving picture', async ({ browser }) => {
  test.setTimeout(180_000);
  const host = await (await browser.newContext()).newPage();
  await signUp(host, PEOPLE.latin);
  await host.getByRole('button', { name: /start a meeting/i }).click();
  await expect(stage(host)).toHaveAttribute('data-phase', 'lobby');
  const shownTrack = () =>
    host.evaluate(() => ((document.querySelector('div[data-phase] video') as HTMLVideoElement).srcObject as MediaStream | null)?.getVideoTracks()[0]?.id);
  const camera = await shownTrack();

  await host.getByRole('button', { name: /blur off/i }).click();
  await expect(host.getByRole('button', { name: /blur on/i })).toBeVisible();
  await expect.poll(shownTrack, { timeout: 30_000 }).not.toBe(camera);

  // The test browser has no graphics card, so the blur runs slowly and everything around it waits longer.
  await host.keyboard.press('Enter');
  await expect(stage(host)).toHaveAttribute('data-phase', 'room', { timeout: 60_000 });
  const code = meetingCodeFrom(host);
  const guest = await aThirdPerson(browser, code, PEOPLE.cyrillic);
  // The guest's picture of the host keeps getting new frames, so it is live rather than a frozen one.
  const hostSeenByGuest = tileOf(guest, PEOPLE.latin).locator('video');
  const framesSeen = () => hostSeenByGuest.evaluate((video: HTMLVideoElement) => video.getVideoPlaybackQuality().totalVideoFrames);
  const keepsMoving = async () => {
    const before = await framesSeen();
    await guest.waitForTimeout(2000);
    return (await framesSeen()) > before;
  };
  await expect.poll(keepsMoving, { timeout: 60_000 }).toBe(true);

  await host.getByRole('button', { name: /blur on/i }).click();
  await expect.poll(shownTrack, { timeout: 30_000 }).toBe(camera);
  await expect.poll(keepsMoving, { timeout: 30_000 }).toBe(true);

  await host.getByRole('button', { name: /blur off/i }).click();
  await expect.poll(shownTrack, { timeout: 30_000 }).not.toBe(camera);
  await expect.poll(keepsMoving, { timeout: 60_000 }).toBe(true);

  await host.close();
  await guest.close();
});

test('on a phone the host’s bar fits the screen, with recording and host controls under More', async ({ browser }) => {
  const host = await (await browser.newContext({ viewport: { width: 360, height: 780 }, hasTouch: true })).newPage();
  await signUp(host, PEOPLE.latin);
  await startAndJoin(host);
  const guest = await aThirdPerson(browser, meetingCodeFrom(host), PEOPLE.cyrillic);
  await expect(tileOf(host, PEOPLE.cyrillic)).toBeVisible();

  const outside = await host.evaluate(() =>
    [...document.querySelectorAll('footer button')].filter((button) => {
      const box = button.getBoundingClientRect();
      return box.width > 0 && (box.right > innerWidth + 1 || box.left < -1);
    }).length,
  );
  expect(outside).toBe(0);

  await host.getByRole('button', { name: 'More' }).click();
  await expect(host.getByRole('button', { name: 'Record' })).toBeVisible();
  await expect(host.getByRole('switch', { name: /ask to join/i })).toBeVisible();
  await host.getByRole('button', { name: 'End meeting for everyone' }).click();
  await host.getByRole('button', { name: 'Click again to end it for everyone' }).click();
  await expect(guest.getByText('The host ended the meeting.')).toBeVisible();

  await host.close();
  await guest.close();
});

test('the room’s bars never overlap, from a phone on its side to a wide screen, and full screen comes and goes', async ({ browser }) => {
  const { host, guest } = await hostAndGuest(browser);
  await expect(tileOf(host, PEOPLE.cyrillic)).toBeVisible();

  for (const [width, height] of [[1891, 884], [1280, 720], [1024, 768], [768, 1024], [844, 390], [390, 844]] as const) {
    await host.setViewportSize({ width, height });
    await expect.poll(() => roomProblems(host), { message: `${width}x${height}` }).toEqual([]);
    // The point stays on your name, the wordmark it came from smaller or not.
    await expect.poll(() => pointDistanceTo(host, LANDING), { message: `${width}x${height}` }).toBeLessThan(1.5);
  }

  await host.setViewportSize({ width: 1891, height: 884 });
  await host.getByRole('button', { name: 'Full screen' }).click();
  await expect.poll(() => host.evaluate(() => document.fullscreenElement === document.documentElement)).toBe(true);
  await expect(host.getByRole('button', { name: 'Full screen' })).toHaveAttribute('aria-pressed', 'true');
  await host.keyboard.press('f');
  await expect.poll(() => host.evaluate(() => document.fullscreenElement)).toBeNull();

  // F is a letter like any other while you type in the chat.
  await host.getByRole('button', { name: /^chat/i }).click();
  await host.getByPlaceholder('Message everyone').fill('f');
  await expect.poll(() => host.evaluate(() => document.fullscreenElement)).toBeNull();

  await host.close();
  await guest.close();
});

test('layouts: tiles pin nobody, spotlight shows only the big frame, and camera-off people can be counted instead', async ({ browser }) => {
  const { host, guest, code } = await hostAndGuest(browser);
  const mei = await aThirdPerson(browser, code, PEOPLE.oneWord);
  await expect(tileOf(host, PEOPLE.oneWord)).toBeVisible();
  const tiles = host.locator('section[aria-label="Meeting"] [data-person]');
  await host.getByRole('button', { name: 'Layout' }).click();

  await host.getByRole('radio', { name: 'Tiles' }).click();
  await tileOf(host, PEOPLE.oneWord).hover();
  await expect(tileOf(host, PEOPLE.oneWord).getByRole('button', { name: 'Pin' })).toHaveCount(0);

  // Spotlight: one person in the big frame, you floating over its corner, everyone else counted.
  await host.getByRole('radio', { name: 'Spotlight' }).click();
  await expect(tiles).toHaveCount(1);
  await expect(host.getByRole('button', { name: 'Move your tile to another corner' })).toBeVisible();
  await expect.poll(() => pointDistanceTo(host, LANDING)).toBeLessThan(1.5);

  // Only cameras on: Mei turns hers off and is counted rather than given a tile.
  await host.getByRole('radio', { name: 'Auto' }).click();
  await host.getByRole('switch', { name: /only people with cameras on/i }).click();
  await mei.getByRole('button', { name: /camera on/i }).click();
  await expect(tileOf(host, PEOPLE.oneWord)).toHaveCount(0);
  await expect(host.getByRole('button', { name: /1 more in the call/i })).toBeVisible();
  await expect.poll(() => roomProblems(host)).toEqual([]);

  // The choice is remembered for the next call on this device.
  await host.reload();
  await expect(stage(host)).toHaveAttribute('data-phase', 'lobby');
  expect(await host.evaluate(() => JSON.parse(localStorage.getItem('meetsphere:layout') ?? '{}').camerasOnly)).toBe(true);

  for (const page of [host, guest, mei]) await page.close();
});

test('on a phone, one other person fills the screen and your floating tile can be dragged to another corner', async ({ browser }) => {
  const host = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage();
  await signUp(host, PEOPLE.latin);
  await startAndJoin(host);
  const guest = await aThirdPerson(browser, meetingCodeFrom(host), PEOPLE.cyrillic);
  await expect(tileOf(host, PEOPLE.cyrillic)).toBeVisible();

  const grid = (await host.locator('section[aria-label="Meeting"] header + div').boundingBox())!;
  const other = (await tileOf(host, PEOPLE.cyrillic).boundingBox())!;
  expect(other.width).toBeCloseTo(grid.width, 0);
  expect(other.height).toBeCloseTo(grid.height, 0);
  await expect.poll(() => roomProblems(host)).toEqual([]);

  const mover = host.getByRole('button', { name: 'Move your tile to another corner' });
  const from = (await mover.boundingBox())!;
  expect(from.x + from.width).toBeGreaterThan(grid.x + grid.width / 2);
  await host.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await host.mouse.down();
  await host.mouse.move(grid.x + 40, grid.y + 60, { steps: 8 });
  await host.mouse.up();
  await expect.poll(async () => (await stage(host).boundingBox())!.x).toBeLessThan(grid.x + 20);
  await expect.poll(async () => (await stage(host).boundingBox())!.y).toBeLessThan(grid.y + 20);
  await expect.poll(() => pointDistanceTo(host, LANDING)).toBeLessThan(1.5);

  await host.close();
  await guest.close();
});

test('the board opens in a frame for everyone, speaks only to xDocs, and nothing of the room lies on it', async ({ browser }) => {
  const { host, guest } = await hostAndGuest(browser);
  // Home links back to a meeting's board only once a board has opened for you in it.
  const home = await host.context().newPage();
  await home.goto('/');
  const backToBoard = home.getByRole('link', { name: 'Open the board from New meeting' });
  await expect(home.getByRole('list', { name: 'Earlier' })).toContainText('New meeting');
  await expect(backToBoard).toHaveCount(0);

  const board = host.getByRole('button', { name: /^Board$/ });
  // The calls server is started with the stand-in's address; without it there is no board to test.
  await expect(board, 'no Board button: the calls server runs without XDOCS_URL and CALL_BOARD_SECRET').toHaveCount(1);
  await board.click();
  await host.getByRole('button', { name: 'New board for this meeting' }).click();

  const frameOf = (page: Page) => page.locator('figure iframe');
  await expect(frameOf(host)).toHaveAttribute('src', 'http://localhost:3108/call-board');
  // Everyone else sees it once the board says it is open, headed by whose it is.
  await expect(frameOf(guest)).toBeVisible();
  await expect(guest.locator('figure figcaption')).toContainText(`Board · opened by ${PEOPLE.latin}`);
  await expect(host.locator('figure figcaption')).toContainText('Board · opened by you');
  // Now it does, by the meeting's code alone: xDocs decides who may see that board.
  await expect
    .poll(async () => {
      await home.reload();
      return (await backToBoard.count()) ? backToBoard.getAttribute('href') : null;
    })
    .toBe(`http://localhost:3108/meeting/${meetingCodeFrom(host)}`);
  await expect(backToBoard).toHaveAttribute('target', '_blank');
  await home.close();

  // The opener's frame got a pass from the page that holds it, and everyone's frame gets voices.
  const received = (page: Page) =>
    page.frameLocator('figure iframe').locator('body').evaluate(() => (window as unknown as { received: { origin: string; data: { type: string; pass?: string; link?: string | null } }[] }).received);
  await expect.poll(async () => (await received(host)).find((m) => m.data.type === 'meetsphere:pass')?.data.pass?.length ?? 0).toBeGreaterThan(20);
  const pass = (await received(host)).find((m) => m.data.type === 'meetsphere:pass')!;
  expect(pass.origin).toBe('http://localhost:3102');
  expect(pass.data.link).toBeNull();
  await expect.poll(async () => (await received(guest)).some((m) => m.data.type === 'meetsphere:voices')).toBe(true);
  // Both are talking (the stand-in microphones play a tone), so each frame names the other as the speaker,
  // by the same id the voices use: the board can follow them.
  const hostId = (pass.data as { identity?: string }).identity;
  expect(hostId).toBeTruthy();
  const speakerIn = async (page: Page) =>
    (await received(page)).filter((m) => m.data.type === 'meetsphere:speaker').map((m) => (m.data as { identity?: string | null }).identity).at(-1);
  await expect.poll(() => speakerIn(guest)).toBe(hostId);
  await expect.poll(async () => typeof (await speakerIn(host))).toBe('string');
  await expect.poll(() => speakerIn(host)).not.toBe(hostId);

  // Every inner corner is the board's own once the tiles have moved aside, and its head sits above it, outside.
  for (const page of [host, guest]) {
    const hits = () => page.evaluate(() => {
      const frame = document.querySelector('figure iframe')!;
      const f = frame.getBoundingClientRect();
      const at = (x: number, y: number) => {
        const hit = document.elementFromPoint(x, y);
        return hit === frame ? 'board' : `${hit?.tagName.toLowerCase()}.${hit?.className}`;
      };
      const head = document.querySelector('figure figcaption')!.getBoundingClientRect();
      return [at(f.left + 4, f.top + 4), at(f.right - 4, f.top + 4), at(f.left + 4, f.bottom - 4), at(f.right - 4, f.bottom - 4), head.bottom <= f.top];
    });
    await expect.poll(hits).toEqual(['board', 'board', 'board', 'board', true]);
  }

  // Closing it takes it away for everyone.
  await host.getByRole('button', { name: 'Close board' }).click();
  await expect(frameOf(host)).toHaveCount(0);
  await expect(frameOf(guest)).toHaveCount(0);

  await host.close();
  await guest.close();
});

test('a call started from a board: sign in, a new meeting, and that board open for everyone once you join', async ({ browser }) => {
  const link = 'http://localhost:3108/join/AbC123xyz789';
  const host = await (await browser.newContext()).newPage();
  // Signed out, the link asks you to sign in first, then carries on.
  await host.goto(`/new?board=${encodeURIComponent(link)}`);
  await expect(host).toHaveURL(/\/sign-in\?next=/);
  await host.getByRole('link', { name: 'Create an account' }).click();
  await host.getByLabel(/your name/i).fill(PEOPLE.latin);
  await host.getByLabel('Email').fill(`board-start-${Date.now()}@meetsphere.test`);
  await host.getByLabel(/password/i).fill('local-test-only-8x');
  await host.getByRole('button', { name: /create/i }).click();
  await expect(host).toHaveURL(/\/m\/[a-z]{3}-[a-z]{4}-[a-z]{3}\?board=/);
  await expect(stage(host)).toHaveAttribute('data-phase', 'lobby');
  await host.keyboard.press('Enter');

  await expect(host.locator('figure iframe')).toBeVisible();
  await expect(host).toHaveURL(/\/m\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  const pass = () =>
    host
      .frameLocator('figure iframe')
      .locator('body')
      .evaluate(() => (window as unknown as { received: { data: { type: string; link?: string | null } }[] }).received.find((m) => m.data.type === 'meetsphere:pass'));
  await expect.poll(async () => (await pass())?.data.link).toBe(link);

  // Anyone joining sees it too.
  const guest = await aThirdPerson(browser, meetingCodeFrom(host), PEOPLE.cyrillic);
  await expect(guest.locator('figure figcaption')).toContainText(`Board · opened by ${PEOPLE.latin}`);

  // A link from anywhere else starts nothing.
  await host.goto(`/new?board=${encodeURIComponent('https://evil.example/join/AbC123xyz789')}`);
  await expect(host.getByRole('heading', { level: 1 })).toHaveText(/not\s*a\s*board/i);

  await host.close();
  await guest.close();
});

/** What the xDocs stand-in heard about a meeting being gone, as xDocs would read it. */
const goneNotesFor = async (page: Page, code: string) =>
  ((await (await page.request.get('http://localhost:3108/notes')).json()) as { m: string }[]).filter((note) => note.m === code);

test('cancelling a scheduled meeting ends a call already running in it, and xDocs hears it is gone', async ({ browser }) => {
  const host = await (await browser.newContext()).newPage();
  await signUp(host, PEOPLE.latin);
  await host.goto('/schedule');
  await host.getByLabel('Title').fill('Design review');
  await host.getByRole('button', { name: /schedule/i }).click();
  await expect(host).toHaveURL(/\/$/);
  const change = await host.getByRole('link', { name: 'Change or cancel Design review' }).getAttribute('href');
  const code = new URL(change!, 'http://x').searchParams.get('code')!;

  await host.goto(`/m/${code}`);
  await expect(stage(host)).toHaveAttribute('data-phase', 'lobby');
  await host.keyboard.press('Enter');
  await expect(stage(host)).toHaveAttribute('data-phase', 'room');
  const guest = await aThirdPerson(browser, code, PEOPLE.cyrillic);
  await expect(tileOf(guest, PEOPLE.latin)).toBeVisible();

  const second = await host.context().newPage();
  await second.goto(change!);
  await second.getByRole('button', { name: 'Cancel the meeting' }).click();
  await second.getByRole('button', { name: 'Click again to cancel it' }).click();
  await expect(second).toHaveURL(/\/$/);
  await expect(guest.getByRole('heading', { level: 1 })).toHaveText(/meeting\s*ended/i);
  // xDocs hears it is gone, once, and ends the access its calls gave anyone to boards there.
  await expect.poll(() => goneNotesFor(second, code)).toEqual([{ type: 'application/json', k: 'meeting-deleted', m: code, e: expect.any(Number) }]);

  for (const page of [second, host, guest]) await page.close();
});

test('a host deleting their account ends the call they host, and xDocs hears the meeting is gone', async ({ browser }) => {
  const { host, guest, code } = await hostAndGuest(browser);
  await expect(tileOf(guest, PEOPLE.latin)).toBeVisible();
  const settings = await host.context().newPage();
  await settings.goto('/settings');
  const remove = settings.getByRole('region', { name: 'Delete the account' });
  await remove.getByLabel(/your password/i).fill(TEST_PASSWORD);
  await remove.getByRole('button', { name: 'Delete account' }).click();
  await remove.getByRole('button', { name: 'Click again to delete it' }).click();
  await expect(settings).toHaveURL(/\/$/);
  await expect(guest.getByRole('heading', { level: 1 })).toHaveText(/meeting\s*ended/i);
  await expect.poll(() => goneNotesFor(guest, code)).toEqual([{ type: 'application/json', k: 'meeting-deleted', m: code, e: expect.any(Number) }]);

  for (const page of [settings, host, guest]) await page.close();
});

test('the host can let someone back in after removing them, from the card it leaves or from People', async ({ browser }) => {
  const { host, guest, code } = await hostAndGuest(browser);
  const guestTile = tileOf(host, PEOPLE.cyrillic);
  await guestTile.hover();
  await guestTile.getByRole('button', { name: 'Remove' }).click();
  await expect(guest.getByRole('heading', { level: 1 })).toHaveText(/you\s*were\s*removed/i);

  // From the card: let back in, and the guest's Try again takes them back into the call.
  const card = host.getByRole('region', { name: 'Asking to join' }).getByRole('status');
  await expect(card).toContainText(`${PEOPLE.cyrillic} was removed`);
  await card.getByRole('button', { name: 'Let back in' }).click();
  await guest.getByRole('button', { name: 'Try again' }).click();
  await expect(stage(guest)).toHaveAttribute('data-phase', 'lobby');
  await guest.keyboard.press('Enter');
  await expect(tileOf(host, PEOPLE.cyrillic)).toBeVisible({ timeout: 30_000 });

  // From People: removed again, the card left alone, then let back in from the list.
  await tileOf(host, PEOPLE.cyrillic).hover();
  await tileOf(host, PEOPLE.cyrillic).getByRole('button', { name: 'Remove' }).click();
  await expect(guest.getByRole('heading', { level: 1 })).toHaveText(/you\s*were\s*removed/i);
  await host.getByRole('button', { name: /^People/ }).first().click();
  const away = host.getByRole('region', { name: 'Turned away' });
  // Names are set in two lines, as on a tile.
  await expect(away).toContainText(PEOPLE.cyrillic.split(' ')[0]!);
  await away.getByRole('button', { name: 'Let back in' }).click();
  await expect(away).toHaveCount(0);
  await guest.getByRole('button', { name: 'Try again' }).click();
  await expect(stage(guest)).toHaveAttribute('data-phase', 'lobby');
  await guest.keyboard.press('Enter');
  await expect(tileOf(host, PEOPLE.cyrillic).first()).toBeVisible({ timeout: 30_000 });

  void code;
  await host.close();
  await guest.close();
});

test('someone trying MeetSphere without an account hosts the meeting they start, host controls included', async ({ browser }) => {
  const host = await (await browser.newContext()).newPage();
  await host.goto('/');
  await host.getByRole('button', { name: /start a meeting/i }).click();
  await expect(host.getByRole('heading', { level: 1 })).toHaveText(/new\s*meeting/i, { timeout: 15_000 });
  await host.getByLabel(/your name/i).fill(PEOPLE.latin);
  await host.keyboard.press('Enter');
  await expect(stage(host)).toHaveAttribute('data-phase', 'room');
  const guest = await aThirdPerson(browser, meetingCodeFrom(host), PEOPLE.cyrillic);
  await expect(tileOf(guest, PEOPLE.latin)).toBeVisible();

  await expect(host.getByRole('button', { name: 'Host' })).toBeVisible();
  await tileOf(host, PEOPLE.cyrillic).hover();
  await tileOf(host, PEOPLE.cyrillic).getByRole('button', { name: 'Remove' }).click();
  await expect(guest.getByRole('heading', { level: 1 })).toHaveText(/you\s*were\s*removed/i);

  await host.close();
  await guest.close();
});
