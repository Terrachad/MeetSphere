import { arrangeRoom, floatingSeat, type BigFrame, type RoomInput } from './room-layout';
import { STRIP_TILE_MIN_HEIGHT, STRIP_TILE_MIN_WIDTH, TILE_MIN_HEIGHT, TILE_MIN_WIDTH, type Rect } from './tile-layout';

const at = (width: number, height: number): Rect => ({ x: 0, y: 0, width, height });
const AREAS = {
  desktop: at(1795, 660),
  laptop: at(1184, 496),
  tablet: at(672, 816),
  phone: at(366, 656),
  'small phone': at(296, 440),
  'phone on its side': at(796, 272),
};
const BIG: Record<string, BigFrame | null> = {
  nothing: null,
  'a wide screen': { kind: 'screen', aspect: 16 / 9 },
  'an ultrawide screen': { kind: 'screen', aspect: 43 / 18 },
  'an upright screen': { kind: 'screen', aspect: 9 / 16 },
  'a board': { kind: 'board' },
  'a person': { kind: 'person' },
};
const COUNTS = [0, 1, 2, 3, 5, 8, 13, 30];

const inside = (rect: Rect, area: Rect) =>
  rect.x >= area.x - 0.01 &&
  rect.y >= area.y - 0.01 &&
  rect.x + rect.width <= area.x + area.width + 0.01 &&
  rect.y + rect.height <= area.y + area.height + 0.01;
const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;

describe('arrangeRoom, every combination', () => {
  for (const [areaName, area] of Object.entries(AREAS)) {
    for (const [bigName, big] of Object.entries(BIG)) {
      for (const self of ['grid', 'float'] as const) {
        for (const alone of [false, true]) {
          if (alone && !big) continue;
          it(`${areaName}, ${bigName}, your tile ${self}${alone ? ', the big frame alone' : ''}`, () => {
            for (const others of COUNTS) {
              const input: RoomInput = { area, others, big, self, alone };
              const plan = arrangeRoom(input);
              const label = `${others} others`;
              // Your tile floats over the room when you chose it, or when the big frame is alone.
              const floats = self === 'float' || alone;
              const placed = [...plan.seats, ...(plan.big ? [plan.big] : []), ...(!floats && plan.you ? [plan.you] : [])];

              expect(plan.you, label).not.toBeNull();
              // Something fills the room: never a lone corner tile in an empty room. (An upright screen alone on a
              // wide display can only take a fifth of it.)
              const filled = [...plan.seats, ...(plan.big ? [plan.big] : []), plan.you!].reduce((sum, rect) => sum + rect.width * rect.height, 0);
              expect(filled / (area.width * area.height), label).toBeGreaterThan(0.2);
              for (const rect of [...placed, plan.you!]) expect(inside(rect, area), label).toBe(true);
              for (const [index, rect] of placed.entries()) {
                for (const other of placed.slice(index + 1)) expect(overlap(rect, other), label).toBe(false);
              }
              expect(plan.shown, label).toBeLessThanOrEqual(others);
              if (!plan.counted) expect(plan.shown, label).toBe(alone && big ? 0 : others);
              expect(plan.seats.length, label).toBe(plan.shown + (plan.counted && plan.seats.length > plan.shown ? 1 : 0));
              if (big?.kind === 'screen') expect(plan.big!.width / plan.big!.height, label).toBeCloseTo(big.aspect!);
              // Past two tiles, nobody's tile is too small to show a face.
              const tiles = [...plan.seats, ...(!floats ? [plan.you!] : [])];
              if (tiles.length > 2) {
                const least = big ? STRIP_TILE_MIN_WIDTH * 0.8 : TILE_MIN_WIDTH;
                const lowest = big ? STRIP_TILE_MIN_HEIGHT : TILE_MIN_HEIGHT;
                for (const tile of tiles) {
                  expect(tile.width, label).toBeGreaterThanOrEqual(least - 0.5);
                  expect(tile.height, label).toBeGreaterThanOrEqual(lowest - 0.5);
                }
              }
            }
          });
        }
      }
    }
  }
});

describe('arrangeRoom', () => {
  it('gives the one other person the whole of a phone, with you floating over a corner', () => {
    const area = AREAS.phone;
    const plan = arrangeRoom({ area, others: 1, big: null, self: 'float' });
    expect(plan.seats[0]).toEqual(area);
    expect(plan.you!.width).toBeLessThan(area.width / 2);
    expect(plan.you!.x + plan.you!.width).toBeCloseTo(area.width - 12);
    expect(plan.you!.y + plan.you!.height).toBeCloseTo(area.height - 12);
  });

  it('puts your floating tile in the corner you chose', () => {
    const you = floatingSeat(AREAS.desktop, 'top-left');
    expect(you.x).toBe(12);
    expect(you.y).toBe(12);
    expect(you.width / you.height).toBeCloseTo(16 / 9);
  });

  it('gives a board on an upright phone the height, and people one row under it', () => {
    const area = AREAS.phone;
    const plan = arrangeRoom({ area, others: 3, big: { kind: 'board' }, self: 'grid' });
    expect(plan.big!.height).toBeGreaterThan(area.height * 0.6);
    const rows = new Set([...plan.seats, plan.you!].map((seat) => Math.round(seat.y)));
    expect(rows.size).toBe(1);
  });

  it('counts the people past a full row under a big frame on a phone', () => {
    const plan = arrangeRoom({ area: AREAS.phone, others: 8, big: { kind: 'screen', aspect: 16 / 9 }, self: 'grid' });
    expect(plan.counted).toBe(true);
    expect(plan.shown).toBeLessThan(8);
  });

  it('gives you a tile, not a corner, when you are alone or nobody else has a camera', () => {
    for (const hidden of [0, 3]) {
      const plan = arrangeRoom({ area: AREAS.phone, others: 0, hidden, big: null, self: 'float' });
      expect(plan.you!.width).toBeGreaterThan(AREAS.phone.width * 0.9);
      expect(plan.counted).toBe(hidden > 0);
    }
  });

  it('shows only the big frame when it is alone, and counts everyone else', () => {
    const plan = arrangeRoom({ area: AREAS.laptop, others: 4, big: { kind: 'person' }, self: 'float', alone: true });
    expect(plan.seats).toEqual([]);
    expect(plan.counted).toBe(true);
    expect(plan.big!.height).toBeCloseTo(AREAS.laptop.height);
  });

  it('keeps a big call on a phone at tiles a face fits in', () => {
    const plan = arrangeRoom({ area: AREAS.phone, others: 30, big: null, self: 'grid' });
    expect(plan.counted).toBe(true);
    for (const seat of [...plan.seats, plan.you!]) expect(seat.height).toBeGreaterThanOrEqual(TILE_MIN_HEIGHT);
  });

  it('counts the people who get no tile, such as those without a camera, even when everyone else fits', () => {
    const plan = arrangeRoom({ area: AREAS.desktop, others: 2, hidden: 3, big: null, self: 'grid' });
    expect(plan.counted).toBe(true);
    expect(plan.shown).toBe(2);
    expect(plan.seats).toHaveLength(3);
  });

  it('puts a wide screen at the top of an upright phone, and lets people share the room under it', () => {
    const area = AREAS.phone;
    const plan = arrangeRoom({ area, others: 2, big: { kind: 'screen', aspect: 16 / 9 }, self: 'grid' });
    expect(plan.big!.y).toBe(area.y);
    expect(plan.big!.width).toBeCloseTo(area.width);
    const lowest = Math.max(...[...plan.seats, plan.you!].map((seat) => seat.y + seat.height));
    expect(area.height - lowest).toBeLessThan(area.height * 0.15);
  });
});
