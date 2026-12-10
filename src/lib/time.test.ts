import { formatClock, formatElapsed } from './time';

describe('formatElapsed', () => {
  it('shows minutes and seconds under an hour', () => {
    expect(formatElapsed(0)).toBe('00:00');
    expect(formatElapsed(42_000)).toBe('00:42');
    expect(formatElapsed(12 * 60_000 + 5_000)).toBe('12:05');
  });

  it('adds hours once a call passes an hour', () => {
    expect(formatElapsed(3_723_000)).toBe('1:02:03');
  });

  it('never shows negative time', () => {
    expect(formatElapsed(-5_000)).toBe('00:00');
  });
});

describe('formatClock', () => {
  it('uses a 24-hour time and a spelled-out day', () => {
    const { time, day } = formatClock(new Date(2026, 11, 10, 9, 5), 'en-GB');
    expect(time).toBe('09:05');
    expect(day).toBe('Thursday 10 December');
  });
});
