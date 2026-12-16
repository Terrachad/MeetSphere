import 'server-only';
import { and, asc, desc, eq, gte, lt, ne, or, sql } from 'drizzle-orm';
import { createMeetingCode } from '@/lib/meeting-code';
import type { Database } from './db';
import { meeting, meetingVisit, user, type MeetingKind } from './db/schema';

const CODE_ATTEMPTS = 5;

export type MeetingRecord = {
  id: string;
  code: string;
  title: string;
  kind: MeetingKind;
  hostId: string;
  hostName: string;
  /** Set for a scheduled meeting. */
  startsAt: Date | null;
  askToJoin: boolean;
  locked: boolean;
};

/** Inserts a meeting under a fresh code, trying again in the rare case the code is taken. */
export async function createMeeting(
  db: Database,
  input: { hostId: string; title: string; kind: MeetingKind; startsAt?: Date },
  newCode: () => string = createMeetingCode,
): Promise<string> {
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
    const code = newCode();
    const inserted = await db
      .insert(meeting)
      .values({ id: crypto.randomUUID(), code, title: input.title, kind: input.kind, hostId: input.hostId, startsAt: input.startsAt })
      .onConflictDoNothing({ target: meeting.code })
      .returning({ code: meeting.code });
    if (inserted.length) return code;
  }
  throw new Error(`No free meeting code after ${CODE_ATTEMPTS} attempts`);
}

/** Only its host may change or cancel a scheduled meeting; anything else matches nothing. */
const yourScheduled = (code: string, hostId: string) =>
  and(eq(meeting.code, code), eq(meeting.hostId, hostId), eq(meeting.kind, 'scheduled'));

/** A meeting you scheduled, as the form to change it needs it; null when it isn't yours or isn't scheduled. */
export async function scheduledMeetingOf(
  db: Database,
  code: string,
  hostId: string,
): Promise<{ code: string; title: string; startsAt: Date } | null> {
  const [row] = await db
    .select({ code: meeting.code, title: meeting.title, startsAt: meeting.startsAt })
    .from(meeting)
    .where(yourScheduled(code, hostId))
    .limit(1);
  return row?.startsAt ? { code: row.code, title: row.title, startsAt: row.startsAt } : null;
}

/** A new title or time under the same code, so every link already shared still works. */
export async function changeScheduled(db: Database, code: string, hostId: string, input: { title: string; startsAt: Date }): Promise<boolean> {
  const changed = await db
    .update(meeting)
    .set({ title: input.title, startsAt: input.startsAt })
    .where(yourScheduled(code, hostId))
    .returning({ code: meeting.code });
  return changed.length > 0;
}

/** Every meeting someone hosts, by code: the calls their account's deletion has to end. */
export async function hostedCodes(db: Database, hostId: string): Promise<string[]> {
  const rows = await db.select({ code: meeting.code }).from(meeting).where(eq(meeting.hostId, hostId));
  return rows.map((row) => row.code);
}

/** Gone for everyone: its link then says there is no such meeting. */
export async function cancelScheduled(db: Database, code: string, hostId: string): Promise<boolean> {
  const gone = await db.delete(meeting).where(yourScheduled(code, hostId)).returning({ code: meeting.code });
  return gone.length > 0;
}

export async function findMeeting(db: Database, code: string): Promise<MeetingRecord | null> {
  const [row] = await db
    .select({
      id: meeting.id,
      code: meeting.code,
      title: meeting.title,
      kind: meeting.kind,
      hostId: meeting.hostId,
      hostName: user.name,
      startsAt: meeting.startsAt,
      askToJoin: meeting.askToJoin,
      locked: meeting.locked,
    })
    .from(meeting)
    .innerJoin(user, eq(user.id, meeting.hostId))
    .where(eq(meeting.code, code))
    .limit(1);
  return row ?? null;
}

export type UpcomingMeeting = { code: string; title: string; startsAt: Date };

const STILL_UPCOMING_MS = 60 * 60_000;

/** Scheduled meetings you host, soonest first, including any that began within the last hour. */
export async function upcomingMeetings(db: Database, hostId: string, now: Date, limit = 100): Promise<UpcomingMeeting[]> {
  const rows = await db
    .select({ code: meeting.code, title: meeting.title, startsAt: meeting.startsAt })
    .from(meeting)
    .where(
      and(
        eq(meeting.hostId, hostId),
        eq(meeting.kind, 'scheduled'),
        gte(meeting.startsAt, new Date(now.getTime() - STILL_UPCOMING_MS)),
      ),
    )
    .orderBy(asc(meeting.startsAt))
    .limit(limit);
  return rows.filter((row): row is UpcomingMeeting => row.startsAt !== null);
}

/** Joining puts a meeting on your list of earlier ones; joining again moves it to the top. */
export async function noteJoin(db: Database, meetingId: string, userId: string, now: Date): Promise<void> {
  await db
    .insert(meetingVisit)
    .values({ meetingId, userId, firstJoinedAt: now, lastJoinedAt: now })
    .onConflictDoUpdate({ target: [meetingVisit.meetingId, meetingVisit.userId], set: { lastJoinedAt: now } });
}

/** However far off xDocs says a board stays open for someone, Home links to it for no longer than this. */
const BOARD_UNTIL_AT_MOST_MS = 30 * 24 * 60 * 60_000;

/** A board that stays yours, or one that opens for you only until a time. */
export type BoardOpen = 'kept' | Date;

/**
 * What xDocs said when a board opened for you: no time means it stays yours (as it was before xDocs said
 * otherwise), a time that it opens for you until then. A time that is not one, or has passed, marks nothing.
 */
export function readBoardOpen(until: string | null, now: Date): BoardOpen | null {
  if (until === null) return 'kept';
  const at = new Date(until);
  if (Number.isNaN(at.getTime()) || at <= now) return null;
  return new Date(Math.min(at.getTime(), now.getTime() + BOARD_UNTIL_AT_MOST_MS));
}

/**
 * A board from xDocs opened for this person in the meeting's call: Home links them back to it, for good once one
 * stays theirs, and otherwise until the latest time one opens for them.
 */
export async function noteBoardOpen(db: Database, meetingId: string, userId: string, now: Date, open: BoardOpen = 'kept'): Promise<void> {
  await db
    .update(meetingVisit)
    .set(open === 'kept' ? { boardOpenedAt: now } : { boardUntil: sql`greatest(${meetingVisit.boardUntil}, ${open.toISOString()}::timestamp)` })
    .where(and(eq(meetingVisit.meetingId, meetingId), eq(meetingVisit.userId, userId)));
}

export type Visit = { firstJoinedAt: Date; lastJoinedAt: Date; boardOpenedAt: Date | null; boardUntil: Date | null };

/** Takes a meeting off your list of earlier ones, handing back what Undo needs to put it back as it was. */
export async function forgetVisit(db: Database, code: string, userId: string): Promise<Visit | null> {
  const [found] = await db.select({ id: meeting.id }).from(meeting).where(eq(meeting.code, code)).limit(1);
  if (!found) return null;
  const [gone] = await db
    .delete(meetingVisit)
    .where(and(eq(meetingVisit.meetingId, found.id), eq(meetingVisit.userId, userId)))
    .returning({
      firstJoinedAt: meetingVisit.firstJoinedAt,
      lastJoinedAt: meetingVisit.lastJoinedAt,
      boardOpenedAt: meetingVisit.boardOpenedAt,
      boardUntil: meetingVisit.boardUntil,
    });
  return gone ?? null;
}

/** Puts a forgotten visit back with its own times, so the list reads as it did. */
export async function restoreVisit(db: Database, code: string, userId: string, visit: Visit): Promise<boolean> {
  const [found] = await db.select({ id: meeting.id }).from(meeting).where(eq(meeting.code, code)).limit(1);
  if (!found) return false;
  await db
    .insert(meetingVisit)
    .values({ meetingId: found.id, userId, ...visit })
    .onConflictDoNothing({ target: [meetingVisit.meetingId, meetingVisit.userId] });
  return true;
}

/** `hostName` is set only when someone else hosted; `board`, when a board that opened for you in its call still opens. */
export type PreviousMeeting = { code: string; title: string; joinedAt: Date; hostName: string | null; board: boolean };

/**
 * Meetings you joined, most recent first. Your own room is left out, being one click away, and so
 * are your scheduled meetings that are still listed as coming up.
 */
export async function previousMeetings(db: Database, userId: string, now: Date, limit = 100): Promise<PreviousMeeting[]> {
  const rows = await db
    .select({
      code: meeting.code,
      title: meeting.title,
      joinedAt: meetingVisit.lastJoinedAt,
      hostId: meeting.hostId,
      hostName: user.name,
      boardOpenedAt: meetingVisit.boardOpenedAt,
      boardUntil: meetingVisit.boardUntil,
    })
    .from(meetingVisit)
    .innerJoin(meeting, eq(meeting.id, meetingVisit.meetingId))
    .innerJoin(user, eq(user.id, meeting.hostId))
    .where(
      and(
        eq(meetingVisit.userId, userId),
        or(
          ne(meeting.hostId, userId),
          eq(meeting.kind, 'instant'),
          and(eq(meeting.kind, 'scheduled'), lt(meeting.startsAt, new Date(now.getTime() - STILL_UPCOMING_MS))),
        ),
      ),
    )
    .orderBy(desc(meetingVisit.lastJoinedAt))
    .limit(limit);
  return rows.map(({ hostId, hostName, boardOpenedAt, boardUntil, ...row }) => ({
    ...row,
    hostName: hostId === userId ? null : hostName,
    board: boardOpenedAt !== null || (boardUntil !== null && boardUntil > now),
  }));
}

/** Every person has one room with a link that never changes. */
export async function personalRoomCode(db: Database, host: { id: string; name: string }): Promise<string> {
  const find = () =>
    db
      .select({ code: meeting.code })
      .from(meeting)
      .where(and(eq(meeting.hostId, host.id), eq(meeting.kind, 'personal')))
      .limit(1);

  const [existing] = await find();
  if (existing) return existing.code;
  try {
    return await createMeeting(db, { hostId: host.id, title: `${host.name}’s room`, kind: 'personal' });
  } catch (error) {
    // Two tabs opening the room at once: the other one won, so use its room.
    const [winner] = await find();
    if (winner) return winner.code;
    throw error;
  }
}
