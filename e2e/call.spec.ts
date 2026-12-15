import { expect, test } from '@playwright/test';
import { LANDING, pointDistanceTo, pointOffset, signUp, stage, startAndJoin } from './helpers';

test.beforeEach(async ({ page }) => {
  await signUp(page);
});

test('start a meeting, join it, and the point lands after your name', async ({ page }) => {
  await page.goto('/');
  await startAndJoin(page);
  await expect(page.getByText('You’re the only one here.')).toBeVisible();
  await expect(stage(page)).toContainText('Ana');
  await expect.poll(() => pointDistanceTo(page, LANDING)).toBeLessThan(1.5);
});

test('leaving brings the point home to the wordmark', async ({ page }) => {
  await startAndJoin(page);
  await page.getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(stage(page)).toHaveAttribute('data-phase', 'idle');
  expect(await pointOffset(page)).toBeLessThan(0.5);
});

test('a second meeting in the same visit works the same way', async ({ page }) => {
  await startAndJoin(page);
  await page.getByRole('button', { name: 'Leave' }).click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'idle');
  await page.getByRole('button', { name: /start a meeting/i }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(stage(page)).toHaveAttribute('data-phase', 'room');
  await expect.poll(() => pointDistanceTo(page, LANDING)).toBeLessThan(1.5);
});

test('with the camera off, your name moves to the middle and the point goes with it', async ({ page }) => {
  await page.getByRole('button', { name: /start a meeting/i }).click();
  await page.getByRole('button', { name: /camera on/i }).click();
  await expect(stage(page)).toHaveAttribute('data-camera', 'off');
  await page.keyboard.press('Enter');
  await expect(stage(page)).toHaveAttribute('data-phase', 'room');
  await expect.poll(() => pointDistanceTo(page, LANDING)).toBeLessThan(1.5);

  await page.getByRole('button', { name: /camera off/i }).click();
  await expect(stage(page)).toHaveAttribute('data-camera', 'on');
  await expect.poll(() => pointDistanceTo(page, LANDING)).toBeLessThan(1.5);
});

test('with the camera off, the lobby shows your name as people will see it', async ({ page }) => {
  await page.getByRole('button', { name: 'Start a meeting' }).click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'lobby');
  await page.getByRole('button', { name: /camera on/i }).click();
  const lobby = page.getByRole('region', { name: 'Before you join' });
  await expect(lobby.getByText('Camera is off. People see your name.')).toBeVisible();
  await expect(lobby.getByText('Ana', { exact: true })).toBeVisible();
});

test('the frame and the point stay in place when the window is resized', async ({ page }) => {
  await startAndJoin(page);
  await page.setViewportSize({ width: 1440, height: 820 });
  const frameFitsWindow = () =>
    page.evaluate(() => {
      const frame = document.querySelector('div[data-phase]')!.getBoundingClientRect();
      return frame.width > 0 && frame.right <= window.innerWidth && frame.bottom <= window.innerHeight;
    });
  await expect.poll(frameFitsWindow).toBe(true);
  await expect.poll(() => pointDistanceTo(page, LANDING)).toBeLessThan(1.5);
});

test('mic and camera follow their keyboard shortcuts in the room', async ({ page }) => {
  await startAndJoin(page);
  await page.keyboard.press('Control+d');
  await expect(page.getByRole('button', { name: /mic off/i })).toBeVisible();
  await page.keyboard.press('Control+e');
  await expect(stage(page)).toHaveAttribute('data-camera', 'off');
});

test('Escape in the lobby goes back home and releases the camera', async ({ page }) => {
  await page.getByRole('button', { name: /start a meeting/i }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/$/);
  await expect(stage(page)).toHaveAttribute('data-phase', 'idle');
  const live = await page.evaluate(() => (document.querySelector('video') as HTMLVideoElement).srcObject);
  expect(live).toBeNull();
});

test('a meeting you were in shows under Earlier on Home, and one you only opened does not', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /start a meeting/i }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(stage(page)).toHaveAttribute('data-phase', 'idle');
  await page.getByRole('button', { name: 'Earlier' }).click();
  await expect(page.getByText('No meetings yet.')).toBeVisible();

  await startAndJoin(page);
  const code = new URL(page.url()).pathname.split('/').pop()!;
  await page.getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL(/\/$/);

  const earlier = page.getByRole('list', { name: 'Earlier' });
  await expect(earlier.getByRole('link')).toHaveCount(1);
  await expect(earlier.getByRole('link')).toHaveAttribute('href', `/m/${code}`);
  await expect(earlier).toContainText('New meeting');
  await expect(earlier).toContainText('Today');
  await page.getByRole('button', { name: 'Coming up' }).click();
  await expect(page.getByText('Nothing scheduled.')).toBeVisible();
});

test('a meeting can be taken off Earlier, and put back with Undo', async ({ page }) => {
  await startAndJoin(page);
  await page.getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL(/\/$/);
  const earlier = page.getByRole('list', { name: 'Earlier' });
  await expect(earlier.getByRole('link')).toHaveCount(1);

  await earlier.getByRole('button', { name: 'Remove New meeting from your list' }).click();
  await expect(earlier.getByRole('status')).toContainText('New meeting is off your list.');
  await earlier.getByRole('button', { name: 'Undo' }).click();
  await expect(earlier.getByRole('link')).toHaveCount(1);

  // Removed for good once Undo has gone, and still gone after a reload.
  await earlier.getByRole('button', { name: 'Remove New meeting from your list' }).click();
  await expect(earlier.getByRole('button', { name: 'Undo' })).toBeVisible();
  await expect(earlier.getByRole('button', { name: 'Undo' })).toHaveCount(0, { timeout: 10_000 });
  await page.reload();
  await page.getByRole('button', { name: 'Earlier' }).click();
  await expect(page.getByText('No meetings yet.')).toBeVisible();
});

test('in the lobby you can switch microphones, and the new one is live', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /start a meeting/i }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  const mic = page.getByRole('combobox', { name: 'Mic' });
  await expect(mic).toBeVisible();
  // Chrome's test setup has one camera, so there is nothing to choose between.
  await expect(page.getByRole('combobox', { name: 'Camera' })).toHaveCount(0);

  const options = await mic.locator('option').evaluateAll((all) => all.map((o) => (o as HTMLOptionElement).value));
  const other = options.find((value) => value !== options[0] && value !== 'default')!;
  await mic.selectOption(other);

  await expect
    .poll(() =>
      page.evaluate(() => {
        const track = ((document.querySelector('video') as HTMLVideoElement).srcObject as MediaStream).getAudioTracks()[0]!;
        return `${track.getSettings().deviceId} ${track.readyState} ${track.enabled}`;
      }),
    )
    .toBe(`${other} live true`);
  await expect(mic).toHaveValue(other);
  await expect(page.getByRole('button', { name: /mic on/i })).toBeVisible();
});
