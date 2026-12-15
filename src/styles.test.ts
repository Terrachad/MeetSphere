// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return name.endsWith('.css') ? [path] : [];
  });
}

// Every margin, padding and gap takes a step of the scale (--gap-1 to --gap-16 in globals.css), or a token
// built on it, or 0, or a hairline of 1 or 2 px; em-based space belongs to type and is free to follow it.
describe('spacing across the app', () => {
  const SPACING = /(?:^|[;{\s])((?:margin|padding)(?:-[a-z-]+)?|gap|row-gap|column-gap)\s*:\s*([^;{}]+);/g;
  for (const file of cssFiles('src')) {
    it(`${file} takes its spacing from the scale`, () => {
      const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      const loose = [...css.matchAll(SPACING)].flatMap((m) =>
        [...(m[2] ?? '').matchAll(/(?<![\w.#-])-?(\d+(?:\.\d+)?)px\b/g)]
          .map((n) => Number(n[1]))
          .filter((n) => n > 2)
          .map((n) => `${m[1]}: ${n}px`),
      );
      expect(loose).toEqual([]);
    });
  }
});

// Every size of type is a step of one scale, taken from Home's own sizes: captions under icons (11), small print
// (13), the band's and lists' words (14), body (16), Home's line under a title on a phone (17), lead lines (18),
// the line under a title (20), fields (22), Home's times and phone fields (26), and the large figures (34, 40,
// 44). Titles and names are set by their own fitted rules, and an emoji is a picture, not type.
describe('type sizes across the app', () => {
  const SCALE = new Set([11, 13, 14, 16, 17, 18, 20, 22, 26, 34, 40, 44]);
  const SIZE = /(?:^|[;{\s])font-size\s*:\s*([^;{}]+);/g;
  for (const file of cssFiles('src')) {
    it(`${file} sets its type on the scale`, () => {
      const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      const loose = [...css.matchAll(SIZE)]
        .map((m) => (m[1] ?? '').trim())
        // A fitted title or name, a token, or inheriting: the rule that sets it is held elsewhere.
        .filter((value) => /^\d+(\.\d+)?px$/.test(value))
        .map((value) => Number.parseFloat(value))
        .filter((size) => !SCALE.has(size))
        .map((size) => `${size}px`);
      expect(loose).toEqual([]);
    });
  }
});
