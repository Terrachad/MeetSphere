import { rmsLevel, smoothLevel } from './useVoiceLevel';

describe('voice level', () => {
  it('is silent for silence and full for a loud signal', () => {
    expect(rmsLevel(new Float32Array(256))).toBe(0);
    expect(rmsLevel(new Float32Array(256).fill(0.5))).toBe(1);
  });

  it('rises faster than it falls, so the bar does not flicker between words', () => {
    const up = smoothLevel(0, 1);
    const down = 1 - smoothLevel(1, 0);
    expect(up).toBeGreaterThan(down);
  });
});
