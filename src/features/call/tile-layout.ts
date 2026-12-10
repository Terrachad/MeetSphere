export type Rect = { x: number; y: number; width: number; height: number };

const VIDEO_ASPECT = 16 / 9;
/** The tallest a tile may get: a phone camera held upright. */
const UPRIGHT_ASPECT = 9 / 16;

/**
 * Places `count` video tiles inside `area`, choosing the arrangement that gives the largest tiles.
 * On a wide area tiles keep a 16:9 shape. On an upright one, such as a phone, they take the shape of
 * the space they get, from 16:9 down to 9:16, so one person fills the screen rather than a letterbox.
 * The block of tiles is centred; a short last row is centred too.
 */
export function layoutTiles(count: number, area: Rect, gap = 12, aspect?: number): Rect[] {
  if (count <= 0 || area.width <= 0 || area.height <= 0) return [];
  const fixed = aspect ?? (area.height > area.width ? null : VIDEO_ASPECT);

  let best = { columns: 1, width: 0, height: 0 };
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const maxWidth = (area.width - gap * (columns - 1)) / columns;
    const maxHeight = (area.height - gap * (rows - 1)) / rows;
    const shape = fixed ?? Math.min(VIDEO_ASPECT, Math.max(UPRIGHT_ASPECT, maxWidth / maxHeight));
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

const STRIP_SHARE = 0.22;
const STRIP_MIN = 260;

/**
 * When someone shares their screen it takes most of the area, and everyone's tiles stack in a strip
 * on the right. On a narrow screen the strip goes underneath instead.
 */
export function layoutWithSpotlight(count: number, area: Rect, gap = 12): { spotlight: Rect; seats: Rect[] } {
  const upright = area.height > area.width;
  if (upright) {
    const stripHeight = Math.max(area.height * 0.3, 120);
    const spotlight = { x: area.x, y: area.y, width: area.width, height: area.height - stripHeight - gap };
    const strip = { x: area.x, y: area.y + spotlight.height + gap, width: area.width, height: stripHeight };
    return { spotlight, seats: layoutTiles(count, strip, gap) };
  }
  const stripWidth = Math.max(area.width * STRIP_SHARE, STRIP_MIN);
  const spotlight = { x: area.x, y: area.y, width: area.width - stripWidth - gap, height: area.height };
  const strip = { x: area.x + spotlight.width + gap, y: area.y, width: stripWidth, height: area.height };
  // The strip is tall but it sits beside a wide screen, so people in it stay 16:9.
  return { spotlight, seats: layoutTiles(count, strip, gap, VIDEO_ASPECT) };
}
