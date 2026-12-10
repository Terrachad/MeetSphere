export type Rect = { x: number; y: number; width: number; height: number };

const VIDEO_ASPECT = 16 / 9;

/**
 * Places `count` video tiles inside `area`, choosing the column count that gives the largest tiles.
 * Tiles keep a 16:9 shape and the block of tiles is centred; a short last row is centred too.
 */
export function layoutTiles(count: number, area: Rect, gap = 12, aspect = VIDEO_ASPECT): Rect[] {
  if (count <= 0 || area.width <= 0 || area.height <= 0) return [];

  let best = { columns: 1, width: 0, height: 0 };
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const maxWidth = (area.width - gap * (columns - 1)) / columns;
    const maxHeight = (area.height - gap * (rows - 1)) / rows;
    const width = Math.min(maxWidth, maxHeight * aspect);
    if (width > best.width) best = { columns, width, height: width / aspect };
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
