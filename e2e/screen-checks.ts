import type { Page } from '@playwright/test';

/** The widths every screen is held at: the narrowest phone, two common ones, a laptop and the owner's window. */
export const WIDTHS = [
  [320, 568],
  [360, 780],
  [390, 844],
  [1280, 720],
  [1891, 884],
] as const;

/** On a phone, everything you press is at least this big, by finger. */
const PHONE = 640;
const TARGET = 40;

/**
 * What is wrong on the screen as it is: a control whose words break onto a second line, anything past the
 * window's right edge that is seen, a page that scrolls sideways, and on a phone a control smaller than a finger.
 * A link inside a sentence is part of the text and keeps the text's height.
 */
export async function screenProblems(page: Page): Promise<string[]> {
  return page.evaluate(
    ({ phone, target }) => {
      // Seen and reachable: not inside something faded out, hidden or made inert.
      const shown = (el: Element) => {
        const b = el.getBoundingClientRect();
        return b.width > 0 && b.height > 0 && !el.closest('[inert]') && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      };
      const name = (el: Element) => (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50);
      // Words that share any height are one line; a row laid out as stacked blocks is a layout, not a wrap.
      const lines = (el: Element) => {
        const blocks = [...el.querySelectorAll('*')].some((c) => {
          const s = getComputedStyle(c);
          return /^(block|flex|grid)$/.test(s.display) && s.flexDirection !== 'row';
        });
        if (blocks) return 1;
        const spans: [number, number][] = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (!node.textContent?.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const b of range.getClientRects()) if (b.width > 1 && b.height > 1) spans.push([b.top + 2, b.bottom - 2]);
        }
        spans.sort((a, b) => a[0] - b[0]);
        let count = 0;
        let end = -Infinity;
        for (const [top, bottom] of spans) {
          if (top > end) count += 1;
          end = Math.max(end, bottom);
        }
        return count;
      };
      const clipped = (el: Element) => {
        for (let up = el.parentElement; up; up = up.parentElement) {
          const s = getComputedStyle(up);
          if (/(hidden|clip|auto|scroll)/.test(s.overflowX + s.overflow) && up.getBoundingClientRect().right <= innerWidth + 1) return true;
        }
        return false;
      };
      const inSentence = (el: Element) => {
        const parent = el.parentElement;
        if (!parent || el.tagName !== 'A') return false;
        return [...parent.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
      };
      const problems: string[] = [];
      const controls = [...document.querySelectorAll('button, a[href], [role="button"], [role="radio"], [role="switch"], select, input:not([type="hidden"])')];
      for (const el of controls) {
        if (!shown(el)) continue;
        const text = (el.textContent || '').trim();
        if (text && text.length < 60 && lines(el) > 1) problems.push(`on two lines: ${name(el)}`);
        // What a finger lands on: every point of a finger-sized square on the control's centre must be the
        // control itself (its own press area included), not empty page and not a neighbour.
        if (innerWidth <= phone && !inSentence(el)) {
          const b = el.getBoundingClientRect();
          const cx = b.left + b.width / 2;
          const cy = b.top + b.height / 2;
          const half = target / 2 - 1;
          const points = [-half, 0, half].flatMap((dx) => [-half, 0, half].map((dy) => [cx + dx, cy + dy] as const));
          const missed = points.filter(([x, y]) => {
            if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
            const hit = document.elementFromPoint(x, y);
            return !hit || !(hit === el || el.contains(hit));
          });
          if (missed.length) {
            const what = missed.map(([x, y]) => document.elementFromPoint(x, y)).find((hit) => hit && hit !== el);
            problems.push(`smaller than a finger: ${name(el) || el.tagName.toLowerCase()}${what ? ` (${what.tagName.toLowerCase()} ${name(what).slice(0, 24)})` : ''}`);
          }
        }
      }
      for (const el of document.querySelectorAll('body *')) {
        if (shown(el) && el.getBoundingClientRect().right > innerWidth + 1 && getComputedStyle(el).position !== 'fixed' && !clipped(el)) {
          problems.push(`past the right edge: ${el.tagName.toLowerCase()} ${name(el)}`);
          break;
        }
      }
      if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('the page scrolls sideways');
      return [...new Set(problems)];
    },
    { phone: PHONE, target: TARGET },
  );
}

/** Each width in turn, waiting for moves to settle, collecting what is wrong at each. */
export async function sweep(page: Page, screen: string, before?: () => Promise<void>): Promise<string[]> {
  const found: string[] = [];
  for (const [width, height] of WIDTHS) {
    await page.setViewportSize({ width, height });
    if (before) await before();
    // Tiles and panels take up to 0.6 s to settle.
    await page.waitForTimeout(700);
    for (const problem of await screenProblems(page)) found.push(`${screen} @${width}: ${problem}`);
  }
  return found;
}
