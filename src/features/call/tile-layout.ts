export type Rect = { x: number; y: number; width: number; height: number };

const VIDEO_ASPECT = 16 / 9;
/** The tallest a tile may get on a wide screen: a 16:9 picture loses a quarter of its width, never a face. */
const WIDE_SCREEN_TALLEST = 4 / 3;
/** The tallest a tile may get: a phone camera held upright, cut a little at its sides, so a phone's tiles
 *  reach the room's edges rather than leave a band above and below. */
const UPRIGHT_ASPECT = 1 / 2;

/**
 * Places `count` video tiles inside `area`, choosing the arrangement that gives the largest tiles.
 * Tiles take the shape of the space they get, from 16:9 down to 4:3 on a wide area, so three people
 * in a row fill the height instead of sitting in a band, and down to 1:2 on an upright one, such as a
 * phone, so one person fills the screen rather than a letterbox. The block of tiles is centred; a
 * short last row is centred too.
 */
export function layoutTiles(count: number, area: Rect, gap = 8, aspect?: number): Rect[] {
  if (count <= 0 || area.width <= 0 || area.height <= 0) return [];
  const tallest = area.height > area.width ? UPRIGHT_ASPECT : WIDE_SCREEN_TALLEST;

  let best = { columns: 1, width: 0, height: 0 };
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const maxWidth = (area.width - gap * (columns - 1)) / columns;
    const maxHeight = (area.height - gap * (rows - 1)) / rows;
    const shape = aspect ?? Math.min(VIDEO_ASPECT, Math.max(tallest, maxWidth / maxHeight));
    const width = Math.min(maxWidth, maxHeight * shape);
    const height = width / shape;
    if (width * height > best.width * best.height) best = { columns, width, height };
  }

  const { columns, width, height } = best;
  const rows = Math.ceil(count / columns);
  const blockHeight = rows * height + (rows - 1) * gap;
  const top = area.y + (area.height - blockHeight) / 2;

  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const inRow = row === rows - 1 ? count - row * columns : columns;
    const rowWidth = inRow * width + (inRow - 1) * gap;
    const left = area.x + (area.width - rowWidth) / 2;
    const column = index - row * columns;
    return { x: left + column * (width + gap), y: top + row * (height + gap), width, height };
  });
}

/** The least of a wide area the strip beside a big frame gets, and the most it may take from it. */
const STRIP_SHARE = 0.22;
const STRIP_MIN = 260;
const STRIP_MOST = 0.3;
/** Narrower than this, a tile can't show a face or a name: the people past it wait off screen. */
export const TILE_MIN_WIDTH = 150;
/** Beside a big frame, tiles are seen at a glance, so they may be smaller. */
export const STRIP_TILE_MIN_WIDTH = 120;
/** A tile shorter than this shows no face, however wide it is. */
export const TILE_MIN_HEIGHT = 84;
/** Beside or under a big frame, a tile is a glance at who is there, so it may be shorter. */
export const STRIP_TILE_MIN_HEIGHT = 64;

/**
 * How many of `count` tiles `place` can lay out with none narrower than `minWidth` or shorter than
 * `minHeight`; at least two, one for you and one that counts the people who don't fit, so a big call
 * stays readable.
 */
export function tilesThatFit(
  count: number,
  place: (count: number) => Rect[],
  minWidth = TILE_MIN_WIDTH,
  minHeight = TILE_MIN_HEIGHT,
): number {
  for (let tried = count; tried > 1; tried--) {
    const seats = place(tried);
    const fit = seats.every((seat) => seat.width >= minWidth - 0.5 && seat.height >= minHeight - 0.5);
    if (seats.length === tried && fit) return tried;
  }
  return Math.min(count, 2);
}

/**
 * When someone shares their screen it takes most of the area at its own shape (`aspect`, width over
 * height), and everyone's tiles stack in a strip beside it, the two centred together. On a narrow
 * screen the strip goes underneath instead.
 */
export function layoutWithSpotlight(
  count: number,
  area: Rect,
  gap = 8,
  aspect = VIDEO_ASPECT,
): { spotlight: Rect; seats: Rect[] } {
  const fit = (width: number, height: number) => {
    const fitted = Math.max(0, Math.min(width, height * aspect));
    return { width: fitted, height: fitted / aspect };
  };

  if (area.height > area.width) {
    const screen = fit(area.width, area.height - Math.max(area.height * 0.3, 120) - gap);
    const spotlight = { x: area.x + (area.width - screen.width) / 2, y: area.y, ...screen };
    const stripTop = area.y + screen.height + gap;
    const strip = { x: area.x, y: stripTop, width: area.width, height: area.y + area.height - stripTop };
    return { spotlight, seats: layoutTiles(count, strip, gap) };
  }

  // The strip is tall but it sits beside a wide screen, so people in it stay 16:9. A screen as tall as the
  // area leaves room at its side, and the strip takes that room, up to a share of the area, so people
  // beside it are as large as they can be without the screen getting smaller.
  const least = Math.min(area.width, Math.max(area.width * STRIP_SHARE, STRIP_MIN));
  const room = area.width - fit(area.width - least - gap, area.height).width - gap;
  const strip = { x: 0, y: area.y, width: Math.max(least, Math.min(room, area.width * STRIP_MOST)), height: area.height };
  const placed = layoutTiles(count, strip, gap, VIDEO_ASPECT);
  const stripLeft = Math.min(...placed.map((seat) => seat.x));
  const stripWidth = placed.length ? Math.max(...placed.map((seat) => seat.x + seat.width)) - stripLeft : 0;
  const screen = fit(area.width - stripWidth - gap, area.height);
  const left = area.x + (area.width - (screen.width + gap + stripWidth)) / 2;
  const spotlight = { x: left, y: area.y + (area.height - screen.height) / 2, ...screen };
  const shift = left + screen.width + gap - stripLeft;
  return { spotlight, seats: placed.map((seat) => ({ ...seat, x: seat.x + shift })) };
}
