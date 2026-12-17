import 'server-only';
import { and, eq, gt, inArray, lt, notExists, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { endBoardsLater } from './board';
import type { Database } from './db';
import { meeting, meetingEntry, meetingVisit, session, user } from './db/schema';
import { forgetOldCounts, LONGEST_LIMIT_MS, withinLimit } from './rate-limit';

/** A temporary account is kept this long, then deleted with everything kept with it once nobody is signed in to it. */
export const GUEST_KEPT_DAYS = 30;
const DAY_MS = 24 * 60 * 60_000;
/** The sweep runs at most this often, whatever the number of guests arriving. */
const SWEEP_EVERY_MS = LONGEST_LIMIT_MS;

/**
 * Deletes temporary accounts (guests, and people trying MeetSphere) older than the kept days that nobody is still
 * signed in to; without a sign-in, nobody can reach one again. Their meetings and visits go with them; a guest
 * can't keep recordings online, so no file is left behind. Says how many people went, and which meetings.
 */
export async function forgetUnusedGuests(db: Database, now = new Date()): Promise<{ people: number; meetings: string[] }> {
  const cutoff = new Date(now.getTime() - GUEST_KEPT_DAYS * DAY_MS);
  const unused = and(
    eq(user.isAnonymous, true),
    lt(user.createdAt, cutoff),
    notExists(
      db
        .select({ one: sql`1` })
        .from(session)
        .where(and(eq(session.userId, user.id), gt(session.expiresAt, now))),
    ),
  );
  // Their meetings first, to know which went; then the people, with everything else of theirs (the database cascades).
  const meetings = await db
    .delete(meeting)
    .where(inArray(meeting.hostId, db.select({ id: user.id }).from(user).where(unused)))
    .returning({ code: meeting.code });
  const gone = await db.delete(user).where(unused).returning({ id: user.id });
  return { people: gone.length, meetings: meetings.map((row) => row.code) };
}

/**
 * Someone who tried MeetSphere, or joined as a guest, and then makes an account or signs in to theirs: what the
 * temporary account had becomes theirs before it is deleted. The meetings it started stay theirs to host (and show
 * among their earlier meetings), and what hosts said about letting it in still stands.
 */
export async function handOverGuest(db: Database, from: string, to: string): Promise<void> {
  if (from === to) return;
  const hosted = await db.update(meeting).set({ hostId: to }).where(eq(meeting.hostId, from)).returning({ id: meeting.id, at: meeting.createdAt });
  if (hosted.length > 0) {
    // Listed as they were in it, a board opened there included; one they never joined, from when it was made.
    const visits = await db
      .select()
      .from(meetingVisit)
      .where(and(eq(meetingVisit.userId, from), inArray(meetingVisit.meetingId, hosted.map((one) => one.id))));
    const visitTo = new Map(visits.map((visit) => [visit.meetingId, visit]));
    await db
      .insert(meetingVisit)
      .values(
        hosted.map((one) => {
          const visit = visitTo.get(one.id);
          return visit
            ? { ...visit, userId: to }
            : { meetingId: one.id, userId: to, firstJoinedAt: one.at, lastJoinedAt: one.at };
        }),
      )
      .onConflictDoNothing();
  }
  // An answer about the account they sign in to wins over one about the temporary account.
  const theirs = alias(meetingEntry, 'theirs');
  await db
    .update(meetingEntry)
    .set({ userId: to })
    .where(
      and(
        eq(meetingEntry.userId, from),
        notExists(
          db
            .select({ one: sql`1` })
            .from(theirs)
            .where(and(eq(theirs.userId, to), eq(theirs.meetingId, meetingEntry.meetingId))),
        ),
      ),
    );
}

/** A sign-in past its end, with the browser and address kept with it: nobody can use it again. */
export async function forgetEndedSignIns(db: Database, now = new Date()): Promise<number> {
  const gone = await db.delete(session).where(lt(session.expiresAt, now)).returning({ id: session.id });
  return gone.length;
}

/**
 * Deletes what has outlived its use: ended sign-ins, temporary accounts past the kept days (xDocs hears their meetings
 * are gone), and limit counts no limit reads any more. Runs as people sign in and once a day, at most once an hour
 * across every server instance.
 */
export async function sweepNowAndThen(db: Database, now = Date.now()): Promise<boolean> {
  if (!(await withinLimit(db, 'sweep', 1, SWEEP_EVERY_MS, now))) return false;
  const { meetings } = await forgetUnusedGuests(db, new Date(now));
  endBoardsLater(meetings);
  await forgetEndedSignIns(db, new Date(now));
  await forgetOldCounts(db, now);
  return true;
}
