// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Database } from './db';
import { meeting, meetingEntry, meetingVisit, rateLimit, schema, session, user } from './db/schema';
import { forgetUnusedGuests, GUEST_KEPT_DAYS, handOverGuest, sweepNowAndThen } from './guests';
import { withinLimit } from './rate-limit';
import { createMeeting } from './meetings';

const DAY = 24 * 60 * 60_000;
const NOW = new Date('2026-12-16T12:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);

async function freshDatabase(): Promise<Database> {
  const db = drizzle({ client: new PGlite(), schema });
  await migrate(db, { migrationsFolder: 'drizzle' });
  return db as unknown as Database;
}

async function addPerson(db: Database, { guest, made, signedInAt }: { guest: boolean; made: Date; signedInAt?: Date }) {
  const id = crypto.randomUUID();
  await db.insert(user).values({ id, name: 'Олена', email: `${id}@example.test`, isAnonymous: guest, createdAt: made });
  if (signedInAt) {
    await db.insert(session).values({
      id: crypto.randomUUID(),
      token: crypto.randomUUID(),
      userId: id,
      expiresAt: new Date(signedInAt.getTime() + 7 * DAY),
      createdAt: signedInAt,
      updatedAt: signedInAt,
    });
  }
  return id;
}

const exists = async (db: Database, id: string) => (await db.select().from(user).where(eq(user.id, id))).length === 1;

describe('forgetUnusedGuests', () => {
  it(`deletes a temporary account after ${GUEST_KEPT_DAYS} days once nobody is signed in to it, with its meetings`, async () => {
    const db = await freshDatabase();
    const idle = await addPerson(db, { guest: true, made: daysAgo(40), signedInAt: daysAgo(35) });
    const never = await addPerson(db, { guest: true, made: daysAgo(31) });
    const code = await createMeeting(db, { hostId: idle, title: 'New meeting', kind: 'instant' });

    expect(await forgetUnusedGuests(db, NOW)).toEqual({ people: 2, meetings: [code] });
    expect(await exists(db, idle)).toBe(false);
    expect(await exists(db, never)).toBe(false);
    expect(await db.select().from(meeting)).toHaveLength(0);
  });

  it('keeps a guest still signed in, a new guest, and every member however idle', async () => {
    const db = await freshDatabase();
    const recent = await addPerson(db, { guest: true, made: daysAgo(90), signedInAt: daysAgo(3) });
    const fresh = await addPerson(db, { guest: true, made: daysAgo(2) });
    const member = await addPerson(db, { guest: false, made: daysAgo(400), signedInAt: daysAgo(300) });

    await createMeeting(db, { hostId: recent, title: 'New meeting', kind: 'instant' });
    await createMeeting(db, { hostId: member, title: 'Standup', kind: 'instant' });

    expect(await forgetUnusedGuests(db, NOW)).toEqual({ people: 0, meetings: [] });
    expect(await db.select().from(meeting)).toHaveLength(2);
    for (const id of [recent, fresh, member]) expect(await exists(db, id)).toBe(true);
  });

  it('deletes ended sign-ins, with their browser and address, and keeps live ones', async () => {
    const db = await freshDatabase();
    await addPerson(db, { guest: false, made: daysAgo(400), signedInAt: daysAgo(20) });
    const live = await addPerson(db, { guest: false, made: daysAgo(400), signedInAt: daysAgo(2) });
    await sweepNowAndThen(db, NOW.getTime());
    expect((await db.select().from(session)).map((row) => row.userId)).toEqual([live]);
  });

  it('sweeps at most once an hour, however many people sign in', async () => {
    const db = await freshDatabase();
    const first = await addPerson(db, { guest: true, made: daysAgo(60) });
    expect(await sweepNowAndThen(db, NOW.getTime())).toBe(true);
    expect(await exists(db, first)).toBe(false);

    const second = await addPerson(db, { guest: true, made: daysAgo(60) });
    expect(await sweepNowAndThen(db, NOW.getTime() + 10 * 60_000)).toBe(false);
    expect(await exists(db, second)).toBe(true);
    expect(await sweepNowAndThen(db, NOW.getTime() + 61 * 60_000)).toBe(true);
    expect(await exists(db, second)).toBe(false);
  });

  it('deletes the count of an address once no limit reads it, and keeps a count still in use', async () => {
    const db = await freshDatabase();
    await withinLimit(db, '203.0.113.7/sign-in/email', 10, 60_000, NOW.getTime() - 2 * 60 * 60_000);
    await withinLimit(db, '203.0.113.8/sign-in/email', 10, 60_000, NOW.getTime() - 5 * 60_000);
    await sweepNowAndThen(db, NOW.getTime());
    const keys = (await db.select().from(rateLimit)).map((row) => row.key).sort();
    expect(keys).toEqual(['203.0.113.8/sign-in/email', 'sweep']);
  });
});

describe('handOverGuest', () => {
  it('gives the meeting someone started while trying MeetSphere to the account they make, among their earlier ones', async () => {
    const db = await freshDatabase();
    const trying = await addPerson(db, { guest: true, made: daysAgo(0) });
    const made = await addPerson(db, { guest: false, made: daysAgo(0) });
    const code = await createMeeting(db, { hostId: trying, title: 'New meeting', kind: 'instant' });

    await handOverGuest(db, trying, made);
    const [moved] = await db.select().from(meeting);
    expect(moved).toMatchObject({ code, hostId: made });
    expect(await db.select().from(meetingVisit)).toEqual([expect.objectContaining({ meetingId: moved!.id, userId: made })]);
  });

  it('keeps when they were in a meeting they started, and the board that opened in it', async () => {
    const db = await freshDatabase();
    const trying = await addPerson(db, { guest: true, made: daysAgo(1) });
    const made = await addPerson(db, { guest: false, made: daysAgo(0) });
    await createMeeting(db, { hostId: trying, title: 'New meeting', kind: 'instant' });
    const [started] = await db.select().from(meeting);
    const joined = { firstJoinedAt: daysAgo(1), lastJoinedAt: daysAgo(0.5), boardOpenedAt: daysAgo(0.75), boardUntil: daysAgo(-0.25) };
    await db.insert(meetingVisit).values({ meetingId: started!.id, userId: trying, ...joined });

    await handOverGuest(db, trying, made);
    const visits = await db.select().from(meetingVisit).where(eq(meetingVisit.userId, made));
    expect(visits).toEqual([{ meetingId: started!.id, userId: made, ...joined }]);
  });

  it('keeps what hosts said about letting a guest in, unless the account they sign in to has its own answer', async () => {
    const db = await freshDatabase();
    const host = await addPerson(db, { guest: false, made: daysAgo(10) });
    const guest = await addPerson(db, { guest: true, made: daysAgo(0) });
    const member = await addPerson(db, { guest: false, made: daysAgo(10) });
    const first = await createMeeting(db, { hostId: host, title: 'One', kind: 'instant' });
    const second = await createMeeting(db, { hostId: host, title: 'Two', kind: 'instant' });
    const [one, two] = await Promise.all([first, second].map(async (code) => (await db.select().from(meeting).where(eq(meeting.code, code)))[0]!));
    const askedAt = NOW;
    await db.insert(meetingEntry).values([
      { meetingId: one!.id, userId: guest, status: 'admitted', askedAt },
      { meetingId: two!.id, userId: guest, status: 'admitted', askedAt },
      { meetingId: two!.id, userId: member, status: 'refused', askedAt },
    ]);

    await handOverGuest(db, guest, member);
    const entries = (await db.select().from(meetingEntry)).map((row) => [row.meetingId === one!.id ? 'one' : 'two', row.userId === member ? 'member' : 'guest', row.status]);
    expect(entries.sort()).toEqual([
      ['one', 'member', 'admitted'],
      ['two', 'guest', 'admitted'],
      ['two', 'member', 'refused'],
    ]);
  });
});
