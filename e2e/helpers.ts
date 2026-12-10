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
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('navigation', { name: 'Account' })).toContainText(name);
  return { name, email };
}

export async function startAndJoin(page: Page) {
  await page.getByRole('button', { name: /start a meeting/i }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/new\s*meeting/i);
  await expect(page).toHaveURL(/\/m\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  await page.keyboard.press('Enter');
  await expect(stage(page)).toHaveAttribute('data-phase', 'room');
}

export const meetingCodeFrom = (page: Page) => new URL(page.url()).pathname.split('/').pop()!;
