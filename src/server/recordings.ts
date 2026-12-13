import 'server-only';
import { and, desc, eq, gte, lt, or, sql } from 'drizzle-orm';
import { RECORDING_LIMITS, uploadRefusal, type UploadRefusal } from '@/lib/recording-rules';
import type { Database } from './db';
import { recording } from './db/schema';

/** An upload that never finished stops holding its share of the storage after this long. */
const STALE_UPLOAD_MS = 60 * 60_000;
const DAY_MS = 86_400_000;

export type RecordingRow = typeof recording.$inferSelect;

/** Space taken: finished recordings still kept, plus uploads that began in the last hour. */
function storedBytes(db: Database, now: Date) {
  const kept = new Date(now.getTime() - RECORDING_LIMITS.keepDays * DAY_MS);
  return db
    .select({ total: sql<number>`coalesce(sum(${recording.bytes}), 0)`.mapWith(Number) })
    .from(recording)
    .where(
      and(
        gte(recording.createdAt, kept),
        or(eq(recording.status, 'ready'), gte(recording.createdAt, new Date(now.getTime() - STALE_UPLOAD_MS))),
      ),
    );
}

export async function storageUsed(db: Database, now = new Date()): Promise<number> {
  const [{ total } = { total: 0 }] = await storedBytes(db, now);
  return total;
}

/**
 * Reserves room for a recording before it is uploaded. A lock makes the check and the reservation one
 * step, so two uploads at once can't both squeeze under the storage limit.
 */
export async function reserveRecording(
  db: Database,
  input: { ownerId: string; meetingCode: string; bytes: number; mimeType: string; durationMs: number },
  now = new Date(),
): Promise<{ id: string; objectKey: string } | { refused: UploadRefusal }> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('meetsphere-recording-storage'))`);
    const [{ total } = { total: 0 }] = await storedBytes(tx as unknown as Database, now);
    const refused = uploadRefusal(input.bytes, total);
    if (refused) return { refused };
    const id = crypto.randomUUID();
    const extension = input.mimeType.startsWith('video/mp4') ? 'mp4' : 'webm';
    const objectKey = `recordings/${input.ownerId}/${id}.${extension}`;
    await tx.insert(recording).values({ id, objectKey, status: 'uploading', createdAt: now, ...input });
    return { id, objectKey };
  });
}

export async function markReady(db: Database, id: string, ownerId: string): Promise<RecordingRow | null> {
  const [row] = await db
    .update(recording)
    .set({ status: 'ready' })
    .where(and(eq(recording.id, id), eq(recording.ownerId, ownerId)))
    .returning();
  return row ?? null;
}

export async function findOwned(db: Database, id: string, ownerId: string): Promise<RecordingRow | null> {
  const [row] = await db.select().from(recording).where(and(eq(recording.id, id), eq(recording.ownerId, ownerId))).limit(1);
  return row ?? null;
}

export async function removeRecording(db: Database, id: string): Promise<void> {
  await db.delete(recording).where(eq(recording.id, id));
}

/** Every file of someone's recordings, finished or not: what their account takes with it when deleted. */
export async function objectKeysOf(db: Database, ownerId: string): Promise<string[]> {
  const rows = await db.select({ objectKey: recording.objectKey }).from(recording).where(eq(recording.ownerId, ownerId));
  return rows.map((row) => row.objectKey);
}

/** Your finished recordings still within the keeping period, newest first. */
export async function listRecordings(db: Database, ownerId: string, now = new Date()): Promise<RecordingRow[]> {
  const kept = new Date(now.getTime() - RECORDING_LIMITS.keepDays * DAY_MS);
  return db
    .select()
    .from(recording)
    .where(and(eq(recording.ownerId, ownerId), eq(recording.status, 'ready'), gte(recording.createdAt, kept)))
    .orderBy(desc(recording.createdAt));
}

/** Rows whose files the bucket has already deleted, or uploads that never finished. */
export async function forgetExpired(db: Database, now = new Date()): Promise<void> {
  const kept = new Date(now.getTime() - RECORDING_LIMITS.keepDays * DAY_MS);
  const stale = new Date(now.getTime() - STALE_UPLOAD_MS);
  await db
    .delete(recording)
    .where(or(lt(recording.createdAt, kept), and(eq(recording.status, 'uploading'), lt(recording.createdAt, stale))));
}
