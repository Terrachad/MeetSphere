import { layoutTiles, layoutWithSpotlight } from './tile-layout';

const area = { x: 0, y: 0, width: 1843, height: 660 };

describe('layoutTiles', () => {
  it('centres one 16:9 tile as large as the area allows', () => {
    const [tile] = layoutTiles(1, area);
    expect(tile!.height).toBeCloseTo(660);
    expect(tile!.width).toBeCloseTo(660 * (16 / 9));
    expect(tile!.x).toBeCloseTo((1843 - tile!.width) / 2);
  });

  it('puts six people in three columns on a wide screen', () => {
    const tiles = layoutTiles(6, area);
    expect(new Set(tiles.map((t) => Math.round(t.y))).size).toBe(2);
    expect(new Set(tiles.map((t) => Math.round(t.x))).size).toBe(3);
  });

  it('centres a short last row', () => {
    const tiles = layoutTiles(5, area);
    const lastRow = tiles.slice(3);
    const middle = (lastRow[0]!.x + lastRow[1]!.x + lastRow[1]!.width) / 2;
    expect(middle).toBeCloseTo(area.width / 2);
  });

  it('stacks people on a phone held upright', () => {
    const tiles = layoutTiles(3, { x: 0, y: 0, width: 366, height: 656 });
    expect(new Set(tiles.map((t) => Math.round(t.x))).size).toBe(1);
  });

  it('lets one person fill a phone held upright instead of a letterbox', () => {
    const phone = { x: 0, y: 0, width: 366, height: 656 };
    const [tile] = layoutTiles(1, phone);
    expect(tile!.width).toBeCloseTo(366);
    expect(tile!.height).toBeGreaterThan(640);
  });

  it('never makes a tile taller than 9:16 or wider than 16:9', () => {
    for (const shape of [{ width: 200, height: 900 }, { width: 366, height: 656 }, { width: 1843, height: 660 }]) {
      for (let count = 1; count <= 8; count++) {
        for (const t of layoutTiles(count, { x: 0, y: 0, ...shape })) {
          expect(t.width / t.height).toBeGreaterThanOrEqual(9 / 16 - 0.001);
          expect(t.width / t.height).toBeLessThanOrEqual(16 / 9 + 0.001);
        }
      }
    }
  });

  it('keeps every tile inside the area', () => {
    for (let count = 1; count <= 12; count++) {
      for (const t of layoutTiles(count, area)) {
        expect(t.x).toBeGreaterThanOrEqual(-0.001);
        expect(t.y).toBeGreaterThanOrEqual(-0.001);
        expect(t.x + t.width).toBeLessThanOrEqual(area.width + 0.001);
        expect(t.y + t.height).toBeLessThanOrEqual(area.height + 0.001);
      }
    }
  });

  it('returns nothing for an empty room or a collapsed area', () => {
    expect(layoutTiles(0, area)).toEqual([]);
    expect(layoutTiles(3, { x: 0, y: 0, width: 0, height: 400 })).toEqual([]);
  });
});

describe('layoutWithSpotlight', () => {
  it('gives a shared screen most of a wide area and stacks people on the right', () => {
    const { spotlight, seats } = layoutWithSpotlight(3, area);
    expect(spotlight.width).toBeGreaterThan(area.width * 0.7);
    for (const seat of seats) {
      expect(seat.x).toBeGreaterThan(spotlight.x + spotlight.width);
      expect(seat.x + seat.width).toBeLessThanOrEqual(area.width + 0.001);
    }
  });

  it('keeps people beside a shared screen 16:9, even one alone in the tall strip', () => {
    const { seats } = layoutWithSpotlight(1, area);
    expect(seats[0]!.width / seats[0]!.height).toBeCloseTo(16 / 9);
  });

  it('puts people underneath on an upright phone', () => {
    const { spotlight, seats } = layoutWithSpotlight(2, { x: 0, y: 0, width: 366, height: 656 });
    for (const seat of seats) expect(seat.y).toBeGreaterThan(spotlight.y + spotlight.height);
  });
});
