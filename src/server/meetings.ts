import 'server-only';
import { and, asc, eq, gte } from 'drizzle-orm';
import { createMeetingCode } from '@/lib/meeting-code';
import type { Database } from './db';
import { meeting, user, type MeetingKind } from './db/schema';

const CODE_ATTEMPTS = 5;

export type MeetingRecord = { code: string; title: string; kind: MeetingKind; hostId: string; hostName: string };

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

export async function findMeeting(db: Database, code: string): Promise<MeetingRecord | null> {
  const [row] = await db
    .select({ code: meeting.code, title: meeting.title, kind: meeting.kind, hostId: meeting.hostId, hostName: user.name })
    .from(meeting)
    .innerJoin(user, eq(user.id, meeting.hostId))
    .where(eq(meeting.code, code))
    .limit(1);
  return row ?? null;
}

export type UpcomingMeeting = { code: string; title: string; startsAt: Date };

const STILL_UPCOMING_MS = 60 * 60_000;

/** Scheduled meetings you host, soonest first, including any that began within the last hour. */
export async function upcomingMeetings(db: Database, hostId: string, now: Date, limit = 6): Promise<UpcomingMeeting[]> {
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
