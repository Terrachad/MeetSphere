'use server';

import { RECORDING_LIMITS, type UploadRefusal } from '@/lib/recording-rules';
import { getDb } from './db';
import { withinLimit } from './rate-limit';
import { findOwned, forgetExpired, markReady, removeRecording, reserveRecording } from './recordings';
import { getViewer } from './session';
import { deleteObject, playbackLink, storageConfigured, storedSize, uploadLink } from './storage';

type StartResult =
  | { id: string; uploadUrl: string }
  | { refused: UploadRefusal | 'too-many' | 'not-configured' | 'signed-out' };

/** Checks the limits and reserves room before the browser uploads anything. */
export async function startRecordingUpload(input: {
  meetingCode: string;
  bytes: number;
  mimeType: string;
  durationMs: number;
}): Promise<StartResult> {
  if (!storageConfigured()) return { refused: 'not-configured' };
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) return { refused: 'signed-out' };
  const db = await getDb();
  if (!(await withinLimit(db, `recording-upload:${viewer.id}`, RECORDING_LIMITS.uploadsPerHour, 60 * 60_000))) {
    return { refused: 'too-many' };
  }
  await forgetExpired(db);
  const reserved = await reserveRecording(db, {
    ownerId: viewer.id,
    meetingCode: input.meetingCode,
    bytes: input.bytes,
    mimeType: input.mimeType,
    durationMs: Math.min(input.durationMs, RECORDING_LIMITS.durationMs),
  });
  if ('refused' in reserved) return reserved;
  return { id: reserved.id, uploadUrl: await uploadLink(reserved.objectKey, input.bytes, input.mimeType) };
}

/** Confirms the file arrived whole; anything else is removed so it never counts against the limit. */
export async function finishRecordingUpload(id: string): Promise<{ ok: boolean }> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false };
  const db = await getDb();
  const row = await findOwned(db, id, viewer.id);
  if (!row) return { ok: false };
  if ((await storedSize(row.objectKey)) === row.bytes) {
    await markReady(db, id, viewer.id);
    return { ok: true };
  }
  await deleteObject(row.objectKey).catch(() => undefined);
  await removeRecording(db, id);
  return { ok: false };
}

export async function recordingPlaybackLink(id: string): Promise<string | null> {
  const viewer = await getViewer();
  if (!viewer) return null;
  const row = await findOwned(await getDb(), id, viewer.id);
  return row?.status === 'ready' ? playbackLink(row.objectKey) : null;
}

export async function deleteRecording(id: string): Promise<{ ok: boolean }> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false };
  const db = await getDb();
  const row = await findOwned(db, id, viewer.id);
  if (!row) return { ok: false };
  await deleteObject(row.objectKey);
  await removeRecording(db, id);
  return { ok: true };
}
