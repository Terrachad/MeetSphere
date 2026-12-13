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
