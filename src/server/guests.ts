import 'server-only';
import { and, eq, gte, lt, notExists, sql } from 'drizzle-orm';
import type { Database } from './db';
import { session, user } from './db/schema';
import { forgetOldCounts, LONGEST_LIMIT_MS, withinLimit } from './rate-limit';

/** A temporary account nobody has used for this long is deleted, with everything kept with it. */
export const GUEST_KEPT_DAYS = 30;
const DAY_MS = 24 * 60 * 60_000;
/** The sweep runs at most this often, whatever the number of guests arriving. */
const SWEEP_EVERY_MS = LONGEST_LIMIT_MS;

/**
 * Deletes temporary accounts (guests, and people trying MeetSphere) older than the kept days whose sign-in hasn't
 * been used in that time either. Their meetings, visits and sign-ins go with them (the database cascades); a guest
 * can't keep recordings online, so no file is left behind. Says how many went.
 */
export async function forgetUnusedGuests(db: Database, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - GUEST_KEPT_DAYS * DAY_MS);
  const gone = await db
    .delete(user)
    .where(
      and(
        eq(user.isAnonymous, true),
        lt(user.createdAt, cutoff),
        notExists(
          db
            .select({ one: sql`1` })
            .from(session)
            .where(and(eq(session.userId, user.id), gte(session.updatedAt, cutoff))),
        ),
      ),
    )
    .returning({ id: user.id });
  return gone.length;
}

/**
 * Deletes what has outlived its use: temporary accounts unused for the kept days, and limit counts no limit reads
 * any more. Runs as people sign in and once a day, at most once an hour across every server instance.
 */
export async function sweepNowAndThen(db: Database, now = Date.now()): Promise<boolean> {
  if (!(await withinLimit(db, 'sweep', 1, SWEEP_EVERY_MS, now))) return false;
  await forgetUnusedGuests(db, new Date(now));
  await forgetOldCounts(db, now);
  return true;
}
