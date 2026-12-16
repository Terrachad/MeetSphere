import 'server-only';
import { and, asc, eq, ne } from 'drizzle-orm';
import type { Database } from './db';
import { meeting, meetingEntry, user } from './db/schema';
import type { MeetingRecord } from './meetings';

/** in: gets a call pass. waiting: asked, the host hasn't answered. refused: the host said no. locked: nobody new gets in. */
export type Admission = 'in' | 'waiting' | 'refused' | 'locked';

async function entryOf(db: Database, meetingId: string, userId: string) {
  const [row] = await db
    .select({ status: meetingEntry.status })
    .from(meetingEntry)
    .where(and(eq(meetingEntry.meetingId, meetingId), eq(meetingEntry.userId, userId)))
    .limit(1);
  return row ?? null;
}

async function setEntry(db: Database, meetingId: string, userId: string, status: 'waiting' | 'admitted', now: Date) {
  await db
    .insert(meetingEntry)
    .values({ meetingId, userId, status, askedAt: now })
    .onConflictDoUpdate({ target: [meetingEntry.meetingId, meetingEntry.userId], set: { status } });
}

type Rules = Pick<MeetingRecord, 'id' | 'hostId' | 'askToJoin' | 'locked'>;

/**
 * Whether this person may join the call now, noting that they asked. The host is always in, and so is
 * anyone let in before, even into a locked meeting. `knocked` is true the first time someone asks to wait.
 */
export async function admit(db: Database, rules: Rules, userId: string, now: Date): Promise<{ admission: Admission; knocked: boolean }> {
  if (userId === rules.hostId) return { admission: 'in', knocked: false };
  const entry = await entryOf(db, rules.id, userId);
  if (entry?.status === 'admitted') return { admission: 'in', knocked: false };
  if (entry?.status === 'refused') return { admission: 'refused', knocked: false };
  if (rules.locked) return { admission: 'locked', knocked: false };
  if (!rules.askToJoin) {
    await setEntry(db, rules.id, userId, 'admitted', now);
    return { admission: 'in', knocked: false };
  }
  if (entry) return { admission: 'waiting', knocked: false };
  await setEntry(db, rules.id, userId, 'waiting', now);
  return { admission: 'waiting', knocked: true };
}

/** Where someone who asked stands, without asking again. */
export async function admissionOf(db: Database, rules: Rules, userId: string): Promise<Admission> {
  if (userId === rules.hostId) return 'in';
  const entry = await entryOf(db, rules.id, userId);
  if (entry?.status === 'admitted') return 'in';
  if (entry?.status === 'refused') return 'refused';
  if (rules.locked) return 'locked';
  return rules.askToJoin ? 'waiting' : 'in';
}

export type Knock = { id: string; name: string };

/** Everyone waiting to be let in, in the order they asked. */
export async function waitingFor(db: Database, meetingId: string): Promise<Knock[]> {
  return db
    .select({ id: meetingEntry.userId, name: user.name })
    .from(meetingEntry)
    .innerJoin(user, eq(user.id, meetingEntry.userId))
    .where(and(eq(meetingEntry.meetingId, meetingId), eq(meetingEntry.status, 'waiting')))
    .orderBy(asc(meetingEntry.askedAt));
}

/** Everyone turned away in this call, removed or refused, for the host to let back in. */
export async function turnedAwayFrom(db: Database, meetingId: string): Promise<Knock[]> {
  return db
    .select({ id: meetingEntry.userId, name: user.name })
    .from(meetingEntry)
    .innerJoin(user, eq(user.id, meetingEntry.userId))
    .where(and(eq(meetingEntry.meetingId, meetingId), eq(meetingEntry.status, 'refused')))
    .orderBy(asc(meetingEntry.askedAt));
}

/** Changing their mind: someone turned away may come in again, as if let in, even into a locked meeting. */
export async function letBackIn(db: Database, meetingId: string, userId: string): Promise<void> {
  await db
    .update(meetingEntry)
    .set({ status: 'admitted' })
    .where(and(eq(meetingEntry.meetingId, meetingId), eq(meetingEntry.userId, userId), eq(meetingEntry.status, 'refused')));
}

/** The host's answer to someone waiting. Only someone who is waiting can be answered. */
export async function answer(db: Database, meetingId: string, userId: string, letIn: boolean): Promise<void> {
  await db
    .update(meetingEntry)
    .set({ status: letIn ? 'admitted' : 'refused' })
    .where(and(eq(meetingEntry.meetingId, meetingId), eq(meetingEntry.userId, userId), eq(meetingEntry.status, 'waiting')));
}

/**
 * A new call in this meeting, when the host arrives to an empty one: unlocked, and nobody let in or
 * turned away last time is remembered. People already waiting stay waiting; ask to join stays as set.
 */
export async function startAfresh(db: Database, meetingId: string): Promise<void> {
  await db.update(meeting).set({ locked: false }).where(eq(meeting.id, meetingId));
  await db.delete(meetingEntry).where(and(eq(meetingEntry.meetingId, meetingId), ne(meetingEntry.status, 'waiting')));
}

/** Someone the host took out of the call can't come back into it. */
export async function turnAway(db: Database, meetingId: string, userId: string, now: Date): Promise<void> {
  await db
    .insert(meetingEntry)
    .values({ meetingId, userId, status: 'refused', askedAt: now })
    .onConflictDoUpdate({ target: [meetingEntry.meetingId, meetingEntry.userId], set: { status: 'refused' } });
}

export async function setRules(db: Database, meetingId: string, rules: { askToJoin?: boolean; locked?: boolean }): Promise<void> {
  await db.update(meeting).set(rules).where(eq(meeting.id, meetingId));
}
