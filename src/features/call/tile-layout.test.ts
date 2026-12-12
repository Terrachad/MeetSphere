import { layoutTiles, layoutWithSpotlight, tilesThatFit } from './tile-layout';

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

  it('lets three people in a row on a wide screen take 4:3 tiles, rather than sit in a band', () => {
    const tiles = layoutTiles(3, area);
    expect(new Set(tiles.map((t) => Math.round(t.y))).size).toBe(1);
    expect(tiles[0]!.width).toBeCloseTo((1843 - 24) / 3);
    expect(tiles[0]!.width / tiles[0]!.height).toBeCloseTo(4 / 3);
  });

  it('never makes a tile on a wide screen taller than 4:3', () => {
    for (let count = 1; count <= 12; count++) {
      for (const t of layoutTiles(count, area)) expect(t.width / t.height).toBeGreaterThanOrEqual(4 / 3 - 0.001);
    }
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
  it('gives a shared screen the full height of a wide area and stacks people on its right', () => {
    const { spotlight, seats } = layoutWithSpotlight(3, area);
    expect(spotlight.height).toBeCloseTo(area.height);
    expect(spotlight.width / spotlight.height).toBeCloseTo(16 / 9);
    for (const seat of seats) {
      expect(seat.x).toBeGreaterThan(spotlight.x + spotlight.width);
      expect(seat.x + seat.width).toBeLessThanOrEqual(area.width + 0.001);
    }
  });

  it('gives people beside a full-height screen the room it leaves, in a big call too', () => {
    const narrowest = { x: 0, y: 0, width: area.width * 0.22, height: area.height };
    for (const count of [2, 6, 8, 12]) {
      const { spotlight, seats } = layoutWithSpotlight(count, area);
      const [least] = layoutTiles(count, narrowest, 12, 16 / 9);
      expect(spotlight.height).toBeCloseTo(area.height);
      for (const seat of seats) {
        expect(seat.width).toBeGreaterThanOrEqual(least!.width - 0.001);
        expect(seat.x).toBeGreaterThan(spotlight.x + spotlight.width);
        expect(seat.x + seat.width).toBeLessThanOrEqual(area.width + 0.001);
      }
    }
  });

  it('never lets the strip take more than about a third of the area', () => {
    const { seats } = layoutWithSpotlight(2, area);
    const left = Math.min(...seats.map((seat) => seat.x));
    const right = Math.max(...seats.map((seat) => seat.x + seat.width));
    expect(right - left).toBeLessThanOrEqual(area.width * 0.3 + 0.001);
  });

  it('gives a screen of any shape its whole shape, inside the area', () => {
    for (const shape of [16 / 9, 16 / 10, 43 / 18, 9 / 16, 4 / 3]) {
      for (const size of [area, { x: 0, y: 0, width: 1184, height: 496 }, { x: 0, y: 0, width: 366, height: 656 }]) {
        const { spotlight } = layoutWithSpotlight(3, size, 12, shape);
        expect(spotlight.width / spotlight.height).toBeCloseTo(shape);
        expect(spotlight.x).toBeGreaterThanOrEqual(-0.001);
        expect(spotlight.y).toBeGreaterThanOrEqual(-0.001);
        expect(spotlight.x + spotlight.width).toBeLessThanOrEqual(size.width + 0.001);
        expect(spotlight.y + spotlight.height).toBeLessThanOrEqual(size.height + 0.001);
      }
    }
  });

  it('keeps the screen at its own shape, and centres it with the people as one block', () => {
    const { spotlight, seats } = layoutWithSpotlight(2, area, 12, 4 / 3);
    expect(spotlight.width / spotlight.height).toBeCloseTo(4 / 3);
    const right = Math.max(...seats.map((seat) => seat.x + seat.width));
    expect(spotlight.x - area.x).toBeCloseTo(area.x + area.width - right);
    expect(seats[0]!.x - (spotlight.x + spotlight.width)).toBeCloseTo(12);
  });

  it('keeps people beside a shared screen 16:9, even one alone in the tall strip', () => {
    const { seats } = layoutWithSpotlight(1, area);
    expect(seats[0]!.width / seats[0]!.height).toBeCloseTo(16 / 9);
  });

  it('puts people underneath on an upright phone, in the room the screen leaves', () => {
    const phone = { x: 0, y: 0, width: 366, height: 656 };
    const { spotlight, seats } = layoutWithSpotlight(2, phone);
    expect(spotlight.width).toBeCloseTo(366);
    expect(spotlight.height).toBeCloseTo(366 / (16 / 9));
    for (const seat of seats) {
      expect(seat.y).toBeGreaterThan(spotlight.y + spotlight.height);
      expect(seat.y + seat.height).toBeLessThanOrEqual(phone.height + 0.001);
    }
  });
});

describe('tilesThatFit', () => {
  it('keeps everyone when every tile is wide enough', () => {
    expect(tilesThatFit(6, (count) => layoutTiles(count, area))).toBe(6);
  });

  it('stops before tiles get too narrow to read, keeping room for you and the count', () => {
    const phone = { x: 0, y: 0, width: 366, height: 656 };
    const fits = tilesThatFit(30, (count) => layoutTiles(count, phone));
    expect(fits).toBeLessThan(30);
    expect(Math.min(...layoutTiles(fits, phone).map((tile) => tile.width))).toBeGreaterThanOrEqual(149.5);
    expect(tilesThatFit(30, () => [])).toBe(2);
  });
});
