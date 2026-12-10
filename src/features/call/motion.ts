export type Point = { x: number; y: number };

/** Durations in ms, tuned by eye at 1891 x 884. */
export const TIMING = {
  aperture: 1150,
  lobbySettle: 1900,
  /** The route changes once the aperture has covered most of the screen. */
  lobbyRoute: 620,
  joinFrame: 900,
  pointFlight: 820,
  pointFlightDelay: 560,
  pointLanding: 340,
  pointHome: 720,
  pointFollow: 520,
  /** Your frame moving to a new seat when someone joins or leaves. */
  reseat: 600,
  leave: 420,
} as const;

/** How far above the straight line the point arcs, in px. */
export const POINT_LIFT = { join: 110, home: 60, nudge: 30 } as const;

export const EASE = {
  aperture: 'cubic-bezier(.76,0,.24,1)',
  travel: 'cubic-bezier(.65,0,.12,1)',
  settle: 'cubic-bezier(.2,.7,.1,1)',
  landing: 'cubic-bezier(.3,0,.2,1)',
} as const;

/** CSS cubic-bezier timing as a function, for motion driven frame by frame. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (progress: number) => number {
  const sample = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (progress) => {
    if (progress <= 0) return 0;
    if (progress >= 1) return 1;
    let low = 0;
    let high = 1;
    let t = progress;
    for (let i = 0; i < 24; i++) {
      t = (low + high) / 2;
      if (sample(x1, x2, t) < progress) low = t;
      else high = t;
    }
    return sample(y1, y2, t);
  };
}

export const travel = cubicBezier(0.65, 0, 0.12, 1);

/** Control point for an arc that rises `lift` px above the higher end, leaning towards the start. */
export function arcControl(from: Point, to: Point, lift: number): Point {
  return { x: from.x + (to.x - from.x) * 0.42, y: Math.min(from.y, to.y) - lift };
}

export function quadratic(from: Point, control: Point, to: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
    y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
  };
}

/** The point swells slightly mid-flight and lands at its own size. */
export function flightScale(t: number): number {
  return 1 + 0.35 * Math.sin(Math.PI * t);
}
