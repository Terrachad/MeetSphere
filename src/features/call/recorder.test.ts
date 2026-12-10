import { recordingFileName, recordingFormat } from './recorder';

describe('recordingFormat', () => {
  it('prefers MP4, which plays everywhere', () => {
    expect(recordingFormat(() => true)).toMatch(/^video\/mp4/);
  });

  it('falls back to WebM, and to nothing when the browser cannot record', () => {
    expect(recordingFormat((type) => type.startsWith('video/webm'))).toBe('video/webm;codecs=vp9,opus');
    expect(recordingFormat(() => false)).toBeNull();
  });
});

describe('recordingFileName', () => {
  it('names the file after the meeting and when it started, with the right extension', () => {
    const at = new Date(2026, 11, 10, 9, 5);
    expect(recordingFileName('abc-defg-hjk', at, 'video/mp4;codecs=avc1')).toBe('meetsphere-abc-defg-hjk-2026-12-10-0905.mp4');
    expect(recordingFileName('abc-defg-hjk', at, 'video/webm')).toBe('meetsphere-abc-defg-hjk-2026-12-10-0905.webm');
  });
});
