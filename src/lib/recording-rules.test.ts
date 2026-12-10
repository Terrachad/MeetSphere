import { formatBytes, RECORDING_LIMITS, uploadRefusal } from './recording-rules';

const MB = 1024 ** 2;

describe('uploadRefusal', () => {
  it('accepts a recording that fits', () => {
    expect(uploadRefusal(200 * MB, 2 * 1024 * MB)).toBeNull();
  });

  it('refuses an empty file, one over the per-file limit, and one that would overfill storage', () => {
    expect(uploadRefusal(0, 0)).toBe('empty');
    expect(uploadRefusal(RECORDING_LIMITS.fileBytes + 1, 0)).toBe('too-big');
    expect(uploadRefusal(100 * MB, RECORDING_LIMITS.storageBytes - 50 * MB)).toBe('storage-full');
  });

  it('keeps the total under Cloudflare’s free 10 GB with room to spare', () => {
    expect(RECORDING_LIMITS.storageBytes + RECORDING_LIMITS.fileBytes).toBeLessThanOrEqual(10 * 1024 ** 3);
  });
});

describe('formatBytes', () => {
  it('reads like people talk about file sizes', () => {
    expect(formatBytes(512)).toBe('1 KB');
    expect(formatBytes(200 * MB)).toBe('200 MB');
    expect(formatBytes(12.5 * MB)).toBe('12.5 MB');
    expect(formatBytes(3 * 1024 ** 3)).toBe('3 GB');
    expect(formatBytes(1.5 * 1024 ** 3)).toBe('1.5 GB');
  });
});
