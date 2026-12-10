/*
 * Cloudflare R2 has no spending cap, so these limits keep every recording inside its free plan:
 * 10 GB of storage, a million uploads and ten million reads a month. The numbers leave headroom.
 */
const GB = 1024 ** 3;

export const RECORDING_LIMITS = {
  /** All recordings together. */
  storageBytes: 8 * GB,
  /** One recording. */
  fileBytes: 1 * GB,
  /** A recording stops itself after this long. */
  durationMs: 60 * 60_000,
  /** Per person. */
  uploadsPerHour: 6,
  /** Recordings are deleted after this many days, by the bucket itself. */
  keepDays: 30,
} as const;

export type UploadRefusal = 'empty' | 'too-big' | 'storage-full';

export function uploadRefusal(sizeBytes: number, storedBytes: number): UploadRefusal | null {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) return 'empty';
  if (sizeBytes > RECORDING_LIMITS.fileBytes) return 'too-big';
  if (storedBytes + sizeBytes > RECORDING_LIMITS.storageBytes) return 'storage-full';
  return null;
}

export const UPLOAD_REFUSAL_MESSAGES: Record<UploadRefusal | 'too-many' | 'not-configured' | 'failed', string> = {
  empty: 'The recording was empty, so there was nothing to save.',
  'too-big': 'The recording was too large to keep online, so it was saved to this computer.',
  'storage-full': 'Recording storage is full, so it was saved to this computer.',
  'too-many': 'Too many recordings this hour, so it was saved to this computer.',
  'not-configured': 'Saved to this computer.',
  failed: 'Couldn’t upload the recording, so it was saved to this computer.',
};

/** Rounds to `places` decimals and drops the zeros a person wouldn't say: 8 GB, not 8.00 GB. */
const spoken = (value: number, places: number) => String(Number(value.toFixed(places)));

export function formatBytes(bytes: number): string {
  if (bytes < 1024 ** 2) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < GB) return `${spoken(bytes / 1024 ** 2, 1)} MB`;
  return `${spoken(bytes / GB, 2)} GB`;
}
