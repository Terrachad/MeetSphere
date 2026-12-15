import { expect, type Page } from '@playwright/test';
import { PEOPLE, TEST_PASSWORD, testEmail } from './fixtures';

/** Distance in px between the centre of the live point and the centre of the spot it should occupy. */
export async function pointDistanceTo(page: Page, selector: string): Promise<number> {
  return page.evaluate((target) => {
    const point = document.querySelector('[data-testid="live-point"]')!.getBoundingClientRect();
    const spot = document.querySelector(target)!.getBoundingClientRect();
    const centre = (r: DOMRect) => [r.left + r.width / 2, r.top + r.height / 2] as const;
    const [px, py] = centre(point);
    const [sx, sy] = centre(spot);
    return Math.hypot(px - sx, py - sy);
  }, selector);
}

/** Where the point sits relative to the wordmark's point position, in px. */
export async function pointOffset(page: Page): Promise<number> {
  return page.evaluate(() => {
    const transform = document.querySelector<HTMLElement>('[data-testid="live-point"]')!.style.transform;
    const [x = 0, y = 0] = (transform.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    return Math.hypot(x, y);
  });
}

export const stage = (page: Page) => page.locator('div[data-phase]');
export const LANDING = 'div[data-phase] [data-landing]';

export async function signUp(page: Page, name: string = PEOPLE.latin) {
  const email = testEmail();
  await page.goto('/sign-in?mode=create');
  await page.getByLabel(/your name/i).fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/password/i).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: /create/i }).click();
  // Making an account hashes the password and writes several rows, slow on a busy development server.
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
  await expect(page.getByRole('navigation', { name: 'Account' })).toContainText(name);
  return { name, email };
}

export async function startAndJoin(page: Page) {
  await page.getByRole('button', { name: /start a meeting/i }).click();
  // The development server builds the meeting's page on first use, which can take longer than a check's usual wait.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/new\s*meeting/i, { timeout: 15_000 });
  await expect(page).toHaveURL(/\/m\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  await page.keyboard.press('Enter');
  await expect(stage(page)).toHaveAttribute('data-phase', 'room');
}

export const meetingCodeFrom = (page: Page) => new URL(page.url()).pathname.split('/').pop()!;

/**
 * What is wrong with the room's layout as it stands: controls on top of each other or off the screen, the
 * title running into the actions, tiles overlapping or outside the room. Empty when all is well.
 */
export async function roomProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const shown = (element: Element) => {
      const box = element.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== 'hidden';
    };
    const overlap = (a: DOMRect, b: DOMRect) =>
      a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const room = document.querySelector('section[aria-label="Meeting"]')!;
    const parts = [
      ...[...room.querySelectorAll('header p, header button, footer button')].filter(shown),
    ].map((element) => ({ name: (element.getAttribute('aria-label') ?? element.textContent ?? '').trim(), box: element.getBoundingClientRect() }));
    for (const [index, part] of parts.entries()) {
      if (part.box.left < -1 || part.box.right > innerWidth + 1) problems.push(`${part.name} is off the screen`);
      for (const other of parts.slice(index + 1)) {
        if (overlap(part.box, other.box)) problems.push(`${part.name} overlaps ${other.name}`);
      }
    }
    const grid = room.querySelector('header + div')!;
    const area = grid.getBoundingClientRect();
    // Your floating tile sits over the others on purpose.
    const tiles = [...grid.querySelectorAll(':scope > div:not([data-floating="true"]), :scope > figure, :scope > button')].filter(shown);
    for (const [index, tile] of tiles.entries()) {
      const box = tile.getBoundingClientRect();
      if (box.left < area.left - 1 || box.right > area.right + 1 || box.top < area.top - 1 || box.bottom > area.bottom + 1) {
        problems.push(`a tile is outside the room`);
      }
      for (const other of tiles.slice(index + 1)) if (overlap(box, other.getBoundingClientRect())) problems.push('two tiles overlap');
    }
    return problems;
  });
}
