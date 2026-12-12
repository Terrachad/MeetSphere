import type { Rect } from './tile-layout';

/**
 * What sits inside a tile keeps one inset from its edges, and the name one size, set in steps by the
 * tile's size rather than sliding with it, so every tile of a size reads the same. `name` is a name
 * without a picture, set large like Home's heading; `tag` is a name over a picture.
 */
const STEPS = [
  { width: 1100, height: 560, inset: 40, name: 72, tag: 20 },
  { width: 800, height: 420, inset: 32, name: 56, tag: 20 },
  { width: 560, height: 300, inset: 28, name: 40, tag: 18 },
  { width: 360, height: 200, inset: 20, name: 28, tag: 16 },
  { width: 220, height: 124, inset: 16, name: 20, tag: 14 },
  // A phone's tile: narrow, but tall enough for a name to sit low in it.
  { width: 170, height: 240, inset: 14, name: 20, tag: 14 },
] as const;
const SMALLEST = { inset: 10, name: 16, tag: 13 } as const;

export type TileScale = { inset: number; name: number; tag: number };

export function tileScale({ width, height }: Pick<Rect, 'width' | 'height'>): TileScale {
  const step = STEPS.find((each) => width >= each.width && height >= each.height) ?? SMALLEST;
  return { inset: step.inset, name: step.name, tag: step.tag };
}

/** The same steps as CSS custom properties, for a tile's style. */
export function tileVars(rect: Pick<Rect, 'width' | 'height'>): Record<string, string> {
  const { inset, name, tag } = tileScale(rect);
  return { '--in': `${inset}px`, '--name-size': `${name}px`, '--tag-size': `${tag}px` };
}
