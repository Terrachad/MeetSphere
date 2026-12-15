import { arcControl, flightScale, quadratic, travel, type Point } from './motion';

type Flight = { finished: Promise<void>; cancel: () => void };

/**
 * Moves an element along an arc with `transform: translate()`, frame by frame.
 * Positions are offsets from where the element sits in the layout.
 */
export function flyAlongArc(
  element: HTMLElement,
  from: Point,
  to: Point,
  { duration, delay = 0, lift, onFrame }: { duration: number; delay?: number; lift: number; onFrame?: (at: Point) => void },
): Flight {
  const control = arcControl(from, to, lift);
  let frame = 0;
  let cancelled = false;
  // Settled once, whether the flight lands or is cut short: whoever waits on it never waits forever.
  let settle = () => {};

  const place = (at: Point, scale = 1) => {
    element.style.transform = `translate(${at.x}px, ${at.y}px) scale(${scale})`;
    onFrame?.(at);
  };

  const finished = new Promise<void>((resolve) => {
    settle = resolve;
    if (duration <= 0) {
      place(to);
      resolve();
      return;
    }
    let start = 0;
    const step = (now: number) => {
      if (cancelled) return resolve();
      start ||= now + delay;
      const progress = Math.min(1, Math.max(0, (now - start) / duration));
      const eased = travel(progress);
      place(quadratic(from, control, to, eased), flightScale(eased));
      if (progress < 1) frame = requestAnimationFrame(step);
      else {
        place(to);
        resolve();
      }
    };
    frame = requestAnimationFrame(step);
  });

  return {
    finished,
    cancel: () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      settle();
    },
  };
}
