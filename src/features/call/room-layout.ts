import {
  layoutTiles,
  layoutWithSpotlight,
  STRIP_TILE_MIN_HEIGHT,
  STRIP_TILE_MIN_WIDTH,
  TILE_MIN_HEIGHT,
  TILE_MIN_WIDTH,
  tilesThatFit,
  type Rect,
} from './tile-layout';

/**
 * How the room is laid out, as you choose it in Layout:
 * - auto: a shared screen, a board or whoever you pin takes the big frame; otherwise everyone gets a tile.
 *   On a phone with one other person, they fill the screen and you float in a corner.
 * - tiles: everyone the same size, you included. Only a shared screen or a board takes the big frame.
 * - speaker: whoever is talking takes the big frame, everyone else sits beside it.
 * - spotlight: only the big frame; everyone else is heard but off screen, and you float in a corner.
 */
export type Layout = 'auto' | 'tiles' | 'speaker' | 'spotlight';
export const LAYOUTS: Layout[] = ['auto', 'tiles', 'speaker', 'spotlight'];

/** Where your own tile goes: chosen by the layout, with everyone, or floating in a corner. */
export type SelfView = 'auto' | 'grid' | 'float';
export type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export type BigFrame = { kind: 'screen' | 'board' | 'person'; aspect?: number };

export type RoomInput = {
  /** The room's space, between its bars. */
  area: Rect;
  /** Everyone else who could have a tile: the person in the big frame is not counted here. */
  others: number;
  /** People who never get a tile, such as those without a camera when only cameras are shown: counted. */
  hidden?: number;
  /** What the big frame shows, when something does. */
  big: BigFrame | null;
  /** Only the big frame, nobody beside it. */
  alone?: boolean;
  /** Your tile with everyone's, or floating in `corner`. */
  self: 'grid' | 'float';
  corner?: Corner;
  gap?: number;
};

export type RoomPlan = {
  big: Rect | null;
  /** The tiles of the people on screen, in order, and then the tile that counts the rest when there is one. */
  seats: Rect[];
  /** How many people have a tile. */
  shown: number;
  /** The last seat counts everyone without a tile. */
  counted: boolean;
  you: Rect | null;
};

const VIDEO_ASPECT = 16 / 9;
const UPRIGHT_ASPECT = 9 / 16;
/** Under a big frame on an upright phone, people sit in one row at most this share of the height. */
const ROW_SHARE = 0.2;
const ROW_LEAST = 96;
const ROW_MOST = 150;

const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

/** Whether the room is laid out like a phone held upright: taller than wide. */
export const upright = (area: Rect) => area.height > area.width;

/**
 * Your tile when it floats: a small upright picture on a phone, a small wide one on a computer, kept a
 * gap away from the room's edges in the corner you put it in.
 */
export function floatingSeat(area: Rect, corner: Corner = 'bottom-right', gap = 12): Rect {
  const tall = upright(area);
  const width = tall ? clamp(area.width * 0.3, 92, 150) : clamp(area.width * 0.17, 150, 280);
  const height = tall ? width * (4 / 3) : width / VIDEO_ASPECT;
  const left = corner.endsWith('left');
  const top = corner.startsWith('top');
  return {
    x: left ? area.x + gap : area.x + area.width - width - gap,
    y: top ? area.y + gap : area.y + area.height - height - gap,
    width,
    height,
  };
}

/** `count` tiles side by side in one row of `strip`, as wide as the row allows, centred. */
function oneRow(count: number, strip: Rect, gap: number): Rect[] {
  if (count <= 0) return [];
  const width = Math.min((strip.width - gap * (count - 1)) / count, strip.height * VIDEO_ASPECT);
  const left = strip.x + (strip.width - (width * count + gap * (count - 1))) / 2;
  return Array.from({ length: count }, (_, index) => ({ x: left + index * (width + gap), y: strip.y, width, height: strip.height }));
}

/** The big frame, as large as `space` allows: a screen keeps its shape, a board or a person fills it. */
function fitBig(big: BigFrame, space: Rect): Rect {
  const shape =
    big.kind === 'screen'
      ? (big.aspect ?? VIDEO_ASPECT)
      : clamp(space.width / space.height, UPRIGHT_ASPECT, big.kind === 'board' ? 21 / 9 : VIDEO_ASPECT);
  const width = Math.min(space.width, space.height * shape);
  const height = width / shape;
  return { x: space.x + (space.width - width) / 2, y: space.y + (space.height - height) / 2, width, height };
}

/**
 * Where everything in the room goes. Pure: the same room, people and choices always give the same plan,
 * so every combination of them can be checked without a call.
 */
export function arrangeRoom({
  area,
  others,
  hidden = 0,
  big,
  alone = false,
  self,
  corner = 'bottom-right',
  gap = 12,
}: RoomInput): RoomPlan {
  const none: RoomPlan = { big: null, seats: [], shown: 0, counted: false, you: null };
  if (area.width <= 0 || area.height <= 0) return none;
  // Floating needs someone to float over: alone, or with only people who get no tile, you have a tile.
  const floating = self === 'float' && others > 0 ? floatingSeat(area, corner, gap) : null;
  const yours = floating ? 0 : 1;
  const counting = hidden > 0 ? 1 : 0;
  const wanted = others + yours + counting;

  // Tiles that fit, and the plan that gives each a place: people first, then the count, then you.
  const plan = (
    place: (count: number) => Rect[],
    least: number,
    bigFor: (count: number) => Rect | null,
    lowest = big ? STRIP_TILE_MIN_HEIGHT : TILE_MIN_HEIGHT,
  ): RoomPlan => {
    const fits = tilesThatFit(wanted, place, least, lowest);
    const counted = fits < wanted || counting > 0;
    const shown = fits < wanted ? Math.max(0, fits - 1 - yours) : others;
    const seats = place(fits);
    return {
      big: bigFor(fits),
      seats: seats.slice(0, shown + (counted ? 1 : 0)),
      shown,
      counted,
      you: floating ?? seats[fits - 1] ?? null,
    };
  };

  if (big && (alone || wanted === 0)) {
    // With only the big frame on screen, you float over its corner whatever you chose.
    return {
      big: fitBig(big, area),
      seats: [],
      shown: 0,
      counted: others + hidden > 0,
      you: floating ?? floatingSeat(area, corner, gap),
    };
  }

  // One other person and you floating: they fill the room edge to edge, unless it is far wider or taller
  // than a picture can be cut to.
  const shape = area.width / area.height;
  if (!big && others === 1 && !hidden && floating && shape >= 0.45 && shape <= 2.1) {
    return { big: null, seats: [area], shown: 1, counted: false, you: floating };
  }

  if (!big) return plan((count) => layoutTiles(count, area, gap), TILE_MIN_WIDTH, () => null);

  if (upright(area)) {
    // An upright phone. A board or a person takes the height, with people in one thin row under it. A
    // screen keeps its shape, so it sits at the top as wide as the phone, and people share what it leaves.
    const rowHeight = clamp(area.height * ROW_SHARE, ROW_LEAST, ROW_MOST);
    const space = { x: area.x, y: area.y, width: area.width, height: area.height - rowHeight - gap };
    const bigRect = { ...fitBig(big, space), y: area.y };
    if (big.kind === 'screen') {
      const below = { x: area.x, y: area.y + bigRect.height + gap, width: area.width, height: area.height - bigRect.height - gap };
      return plan((count) => layoutTiles(count, below, gap), STRIP_TILE_MIN_WIDTH, () => bigRect);
    }
    const row = { x: area.x, y: area.y + area.height - rowHeight, width: area.width, height: rowHeight };
    return plan((count) => oneRow(count, row, gap), STRIP_TILE_MIN_WIDTH * 0.8, () => fitBig(big, space));
  }

  // Wider than tall: the big frame and a strip of people beside it, centred together.
  const aspect = big.kind === 'screen' ? big.aspect : big.kind === 'board' ? 16 / 10 : VIDEO_ASPECT;
  const beside = (count: number) => layoutWithSpotlight(count, area, gap, aspect);
  return plan((count) => beside(count).seats, STRIP_TILE_MIN_WIDTH, (count) => beside(count).spotlight);
}
