import 'server-only';
import { lt, sql } from 'drizzle-orm';
import type { Database } from './db';
import { rateLimit } from './db/schema';

/**
 * Counts one use of `key` and says whether it is still within `max` per `windowMs`.
 * One statement, so two requests at once can't both slip under the limit.
 */
export async function withinLimit(db: Database, key: string, max: number, windowMs: number, now = Date.now()): Promise<boolean> {
  const windowStart = now - windowMs;
  const [row] = await db
    .insert(rateLimit)
    .values({ id: crypto.randomUUID(), key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${rateLimit.lastRequest} < ${windowStart} then 1 else ${rateLimit.count} + 1 end`,
        lastRequest: sql`case when ${rateLimit.lastRequest} < ${windowStart} then ${now} else ${rateLimit.lastRequest} end`,
      },
    })
    .returning({ count: rateLimit.count });
  return (row?.count ?? 1) <= max;
}

/** No limit counts over a longer time than this, so a count older than it is never read again. */
export const LONGEST_LIMIT_MS = 60 * 60_000;

/** Deletes counts nothing will read again, so no address or person is kept for longer than a limit needs. */
export async function forgetOldCounts(db: Database, now = Date.now()): Promise<number> {
  const gone = await db.delete(rateLimit).where(lt(rateLimit.lastRequest, now - LONGEST_LIMIT_MS)).returning({ id: rateLimit.id });
  return gone.length;
}
