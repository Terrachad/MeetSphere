import { arcControl, cubicBezier, flightScale, quadratic, travel } from './motion';

describe('cubicBezier', () => {
  it('starts at 0 and ends at 1', () => {
    const ease = cubicBezier(0.65, 0, 0.12, 1);
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
  });

  it('only moves forward', () => {
    let last = -1;
    for (let p = 0; p <= 1; p += 0.01) {
      const value = travel(p);
      expect(value).toBeGreaterThanOrEqual(last);
      last = value;
    }
  });

  it('matches linear timing when the handles sit on the diagonal', () => {
    const linear = cubicBezier(1 / 3, 1 / 3, 2 / 3, 2 / 3);
    expect(linear(0.25)).toBeCloseTo(0.25, 3);
  });
});

describe('the point’s arc', () => {
  const from = { x: 0, y: 0 };
  const to = { x: 1200, y: 680 };

  it('begins and ends exactly at the two ends', () => {
    const control = arcControl(from, to, 110);
    expect(quadratic(from, control, to, 0)).toEqual(from);
    expect(quadratic(from, control, to, 1)).toEqual(to);
  });

  it('rises above both ends before it comes down', () => {
    const control = arcControl(from, to, 110);
    const highest = Math.min(...Array.from({ length: 51 }, (_, i) => quadratic(from, control, to, i / 50).y));
    expect(highest).toBeLessThan(0);
  });

  it('lands at its own size', () => {
    expect(flightScale(0)).toBe(1);
    expect(flightScale(1)).toBeCloseTo(1, 10);
    expect(flightScale(0.5)).toBeCloseTo(1.35, 10);
  });
});
