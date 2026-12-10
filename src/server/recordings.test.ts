// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { RECORDING_LIMITS } from '@/lib/recording-rules';
import type { Database } from './db';
import { schema, user } from './db/schema';
import { forgetExpired, listRecordings, markReady, reserveRecording } from './recordings';

const MB = 1024 ** 2;

describe('recordings', () => {
  let db: Database;
  let ownerId: string;
  const now = new Date('2026-12-10T10:00:00Z');
  const reserve = (bytes: number, at = now) =>
    reserveRecording(db, { ownerId, meetingCode: 'abc-defg-hjk', bytes, mimeType: 'video/mp4', durationMs: 60_000 }, at);

  beforeEach(async () => {
    const pg = drizzle({ client: new PGlite(), schema });
    await migrate(pg, { migrationsFolder: 'drizzle' });
    db = pg as unknown as Database;
    ownerId = crypto.randomUUID();
    await db.insert(user).values({ id: ownerId, name: 'Ana Ruiz', email: `${ownerId}@example.test` });
  });

  it('reserves room for a recording and lists it once it is ready', async () => {
    const reserved = await reserve(50 * MB);
    expect('objectKey' in reserved && reserved.objectKey).toMatch(new RegExp(`^recordings/${ownerId}/.+\\.mp4$`));
    expect(await listRecordings(db, ownerId, now)).toHaveLength(0);
    if ('id' in reserved) await markReady(db, reserved.id, ownerId);
    expect(await listRecordings(db, ownerId, now)).toHaveLength(1);
  });

  it('refuses once the stored total would pass the limit', async () => {
    const step = RECORDING_LIMITS.fileBytes;
    const fits = Math.floor(RECORDING_LIMITS.storageBytes / step);
    for (let i = 0; i < fits; i++) {
      const reserved = await reserve(step);
      if ('id' in reserved) await markReady(db, reserved.id, ownerId);
    }
    expect(await reserve(step)).toEqual({ refused: 'storage-full' });
  });

  it('holds the limit when uploads arrive at once', async () => {
    const step = RECORDING_LIMITS.fileBytes;
    const results = await Promise.all(Array.from({ length: 12 }, () => reserve(step)));
    expect(results.filter((r) => 'id' in r)).toHaveLength(Math.floor(RECORDING_LIMITS.storageBytes / step));
  });

  it('frees the room held by an upload that never finished, and by recordings past keeping', async () => {
    await reserve(RECORDING_LIMITS.storageBytes - 10 * MB, new Date(now.getTime() - 2 * 60 * 60_000));
    expect('id' in (await reserve(100 * MB))).toBe(true);
    await forgetExpired(db, now);
    expect(await listRecordings(db, ownerId, now)).toHaveLength(0);
  });
});
