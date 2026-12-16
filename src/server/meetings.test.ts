// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Database } from './db';
import { schema, user } from './db/schema';
import {
  cancelScheduled,
  changeScheduled,
  createMeeting,
  findMeeting,
  forgetVisit,
  hostedCodes,
  noteBoardOpen,
  noteJoin,
  personalRoomCode,
  previousMeetings,
  readBoardOpen,
  restoreVisit,
  scheduledMeetingOf,
  upcomingMeetings,
} from './meetings';

describe('what xDocs says as a board opens', () => {
  const now = new Date('2026-12-16T12:00:00Z');

  it('stays yours without a time, opens until a time that is still to come, and marks nothing otherwise', () => {
    expect(readBoardOpen(null, now)).toBe('kept');
    expect(readBoardOpen('2026-12-17T00:00:00Z', now)).toEqual(new Date('2026-12-17T00:00:00Z'));
    expect(readBoardOpen('2026-12-16T11:00:00Z', now)).toBeNull();
    expect(readBoardOpen('soon', now)).toBeNull();
  });

  it('links to a board for a month at most, whatever time xDocs gives', () => {
    expect(readBoardOpen('2030-01-01T00:00:00Z', now)).toEqual(new Date('2027-01-15T12:00:00Z'));
  });
});

async function freshDatabase(): Promise<Database> {
  const db = drizzle({ client: new PGlite(), schema });
  await migrate(db, { migrationsFolder: 'drizzle' });
  return db as unknown as Database;
}

async function addPerson(db: Database, name: string) {
  const id = crypto.randomUUID();
  await db.insert(user).values({ id, name, email: `${id}@example.test` });
  return { id, name };
}

describe('meetings', () => {
  let db: Database;
  beforeEach(async () => {
    db = await freshDatabase();
  });

  it('creates a meeting that can be found by its code, with the host’s name', async () => {
    const host = await addPerson(db, 'Олена Шевченко');
    const code = await createMeeting(db, { hostId: host.id, title: 'New meeting', kind: 'instant' });
    expect(await findMeeting(db, code)).toMatchObject({ code, title: 'New meeting', kind: 'instant', hostName: 'Олена Шевченко' });
  });

  it('picks another code when the first one is taken', async () => {
    const host = await addPerson(db, 'Ana Ruiz');
    await createMeeting(db, { hostId: host.id, title: 'First', kind: 'instant' }, () => 'abc-defg-hjk');
    const codes = ['abc-defg-hjk', 'xyz-wxyz-wxy'];
    const second = await createMeeting(db, { hostId: host.id, title: 'Second', kind: 'instant' }, () => codes.shift()!);
    expect(second).toBe('xyz-wxyz-wxy');
  });

  it('gives up after a few taken codes instead of looping forever', async () => {
    const host = await addPerson(db, 'Ana Ruiz');
    await createMeeting(db, { hostId: host.id, title: 'First', kind: 'instant' }, () => 'abc-defg-hjk');
    await expect(createMeeting(db, { hostId: host.id, title: 'Again', kind: 'instant' }, () => 'abc-defg-hjk')).rejects.toThrow();
  });

  it('keeps one personal room per person, with the same code every time', async () => {
    const host = await addPerson(db, 'Mei');
    const first = await personalRoomCode(db, host);
    const again = await personalRoomCode(db, host);
    expect(again).toBe(first);
    expect(await findMeeting(db, first)).toMatchObject({ kind: 'personal', title: 'Mei’s room' });
  });

  it('returns nothing for a code no one created', async () => {
    expect(await findMeeting(db, 'abc-defg-hjk')).toBeNull();
  });
});

describe('upcoming meetings', () => {
  it('lists only your scheduled meetings, soonest first, including one that just began', async () => {
    const db = await freshDatabase();
    const you = await addPerson(db, 'Ana Ruiz');
    const someoneElse = await addPerson(db, 'Mei');
    const now = new Date('2026-12-10T09:00:00Z');
    const at = (iso: string) => new Date(iso);

    await createMeeting(db, { hostId: you.id, title: 'Later', kind: 'scheduled', startsAt: at('2026-12-10T15:00:00Z') });
    await createMeeting(db, { hostId: you.id, title: 'Soon', kind: 'scheduled', startsAt: at('2026-12-10T09:30:00Z') });
    await createMeeting(db, { hostId: you.id, title: 'Just began', kind: 'scheduled', startsAt: at('2026-12-10T08:40:00Z') });
    await createMeeting(db, { hostId: you.id, title: 'Yesterday', kind: 'scheduled', startsAt: at('2026-12-09T09:00:00Z') });
    await createMeeting(db, { hostId: you.id, title: 'Instant', kind: 'instant' });
    await createMeeting(db, { hostId: someoneElse.id, title: 'Not yours', kind: 'scheduled', startsAt: at('2026-12-10T10:00:00Z') });

    const titles = (await upcomingMeetings(db, you.id, now)).map((m) => m.title);
    expect(titles).toEqual(['Just began', 'Soon', 'Later']);
  });
});

describe('earlier meetings', () => {
  let db: Database;
  beforeEach(async () => {
    db = await freshDatabase();
  });

  const now = new Date('2026-12-10T12:00:00Z');
  const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000);
  const join = async (code: string, userId: string, at: Date) => noteJoin(db, (await findMeeting(db, code))!.id, userId, at);

  it('lists meetings you joined, latest first, naming the host only when it isn’t you', async () => {
    const you = await addPerson(db, 'Ana Ruiz');
    const other = await addPerson(db, 'Олена Шевченко');
    const yours = await createMeeting(db, { hostId: you.id, title: 'Standup', kind: 'instant' });
    const theirs = await createMeeting(db, { hostId: other.id, title: 'Review', kind: 'instant' });
    await join(yours, you.id, hoursAgo(5));
    await join(theirs, you.id, hoursAgo(2));

    expect(await previousMeetings(db, you.id, now)).toEqual([
      { code: theirs, title: 'Review', joinedAt: hoursAgo(2), hostName: 'Олена Шевченко', board: false },
      { code: yours, title: 'Standup', joinedAt: hoursAgo(5), hostName: null, board: false },
    ]);
  });

  it('keeps one entry per meeting, moved up when you join again', async () => {
    const you = await addPerson(db, 'Ana Ruiz');
    const first = await createMeeting(db, { hostId: you.id, title: 'First', kind: 'instant' });
    const second = await createMeeting(db, { hostId: you.id, title: 'Second', kind: 'instant' });
    await join(first, you.id, hoursAgo(6));
    await join(second, you.id, hoursAgo(4));
    await join(first, you.id, hoursAgo(1));

    expect((await previousMeetings(db, you.id, now)).map((m) => m.title)).toEqual(['First', 'Second']);
  });

  it('leaves out your own room and your meetings still coming up, but not other people’s rooms', async () => {
    const you = await addPerson(db, 'Ana Ruiz');
    const other = await addPerson(db, 'Mei');
    await join(await personalRoomCode(db, you), you.id, hoursAgo(1));
    await join(await personalRoomCode(db, other), you.id, hoursAgo(1));
    const soon = await createMeeting(db, { hostId: you.id, title: 'Soon', kind: 'scheduled', startsAt: hoursAgo(-2) });
    const done = await createMeeting(db, { hostId: you.id, title: 'Done', kind: 'scheduled', startsAt: hoursAgo(3) });
    await join(soon, you.id, hoursAgo(1));
    await join(done, you.id, hoursAgo(3));

    const titles = (await previousMeetings(db, you.id, now)).map((m) => m.title);
    expect(titles).toContain('Done');
    expect(titles).not.toContain('Soon');
    expect(titles.filter((t) => t !== 'Done')).toHaveLength(1);
    expect((await previousMeetings(db, you.id, now)).find((m) => m.title !== 'Done')?.hostName).toBe('Mei');
  });

  it('marks a board only for whoever it opened for, through joining again and through Undo', async () => {
    const you = await addPerson(db, 'Ana Ruiz');
    const other = await addPerson(db, 'Олена Шевченко');
    const code = await createMeeting(db, { hostId: you.id, title: 'Review', kind: 'instant' });
    const id = (await findMeeting(db, code))!.id;
    await join(code, you.id, hoursAgo(3));
    await join(code, other.id, hoursAgo(3));
    const boardOf = async (userId: string) => (await previousMeetings(db, userId, now))[0]?.board;

    await noteBoardOpen(db, id, you.id, hoursAgo(2));
    expect(await boardOf(you.id)).toBe(true);
    expect(await boardOf(other.id)).toBe(false);

    await join(code, you.id, hoursAgo(1));
    expect(await boardOf(you.id)).toBe(true);

    const visit = await forgetVisit(db, code, you.id);
    expect(visit).toEqual({ firstJoinedAt: hoursAgo(3), lastJoinedAt: hoursAgo(1), boardOpenedAt: hoursAgo(2), boardUntil: null });
    expect(await previousMeetings(db, you.id, now)).toEqual([]);
    await restoreVisit(db, code, you.id, visit!);
    expect(await boardOf(you.id)).toBe(true);
  });

  it('links a board opened for the call only until its time, and one that stays yours for good', async () => {
    const you = await addPerson(db, 'Ana Ruiz');
    const code = await createMeeting(db, { hostId: you.id, title: 'Review', kind: 'instant' });
    const id = (await findMeeting(db, code))!.id;
    await join(code, you.id, hoursAgo(3));
    const boardAt = async (at: Date) => (await previousMeetings(db, you.id, at))[0]?.board;

    await noteBoardOpen(db, id, you.id, hoursAgo(2), hoursAgo(-10));
    // Opening again with an earlier time never cuts it short.
    await noteBoardOpen(db, id, you.id, hoursAgo(1), hoursAgo(-4));
    expect(await boardAt(now)).toBe(true);
    expect(await boardAt(hoursAgo(-9))).toBe(true);
    expect(await boardAt(hoursAgo(-11))).toBe(false);

    const visit = await forgetVisit(db, code, you.id);
    expect(visit?.boardUntil).toEqual(hoursAgo(-10));
    await restoreVisit(db, code, you.id, visit!);
    expect(await boardAt(hoursAgo(-9))).toBe(true);

    // Once a board stays yours, one opened later for the call only doesn't take the link away.
    await noteBoardOpen(db, id, you.id, now);
    await noteBoardOpen(db, id, you.id, now, hoursAgo(-1));
    expect(await boardAt(hoursAgo(-48))).toBe(true);
  });

  it('marks no board for someone who never joined the meeting', async () => {
    const you = await addPerson(db, 'Ana Ruiz');
    const code = await createMeeting(db, { hostId: you.id, title: 'Review', kind: 'instant' });
    await noteBoardOpen(db, (await findMeeting(db, code))!.id, you.id, hoursAgo(1));
    expect(await previousMeetings(db, you.id, now)).toEqual([]);
  });

  it('shows nobody else’s visits', async () => {
    const you = await addPerson(db, 'Ana Ruiz');
    const other = await addPerson(db, 'Mei');
    await join(await createMeeting(db, { hostId: other.id, title: 'Theirs', kind: 'instant' }), other.id, hoursAgo(1));
    expect(await previousMeetings(db, you.id, now)).toEqual([]);
  });
});

describe('changing and cancelling a scheduled meeting', () => {
  let db: Database;
  beforeEach(async () => {
    db = await freshDatabase();
  });

  it('lets its host change the title and time under the same code', async () => {
    const host = await addPerson(db, 'Ana Ruiz');
    const code = await createMeeting(db, { hostId: host.id, title: 'Review', kind: 'scheduled', startsAt: new Date('2027-01-05T10:00:00Z') });
    const later = new Date('2027-01-06T15:30:00Z');
    expect(await changeScheduled(db, code, host.id, { title: 'Design review', startsAt: later })).toBe(true);
    expect(await scheduledMeetingOf(db, code, host.id)).toEqual({ code, title: 'Design review', startsAt: later });
  });

  it('lists every meeting someone hosts, and only theirs', async () => {
    const host = await addPerson(db, 'Ana Ruiz');
    const other = await addPerson(db, 'Mei');
    const mine = [
      await createMeeting(db, { hostId: host.id, title: 'Review', kind: 'scheduled', startsAt: new Date('2027-01-05T10:00:00Z') }),
      await createMeeting(db, { hostId: host.id, title: 'New meeting', kind: 'instant' }),
    ];
    await createMeeting(db, { hostId: other.id, title: 'Theirs', kind: 'instant' });
    expect((await hostedCodes(db, host.id)).sort()).toEqual(mine.sort());
  });

  it('lets its host cancel it, after which its link finds nothing', async () => {
    const host = await addPerson(db, 'Ana Ruiz');
    const code = await createMeeting(db, { hostId: host.id, title: 'Review', kind: 'scheduled', startsAt: new Date('2027-01-05T10:00:00Z') });
    expect(await cancelScheduled(db, code, host.id)).toBe(true);
    expect(await findMeeting(db, code)).toBeNull();
  });

  it('leaves someone else’s meeting, and meetings that aren’t scheduled, as they are', async () => {
    const host = await addPerson(db, 'Ana Ruiz');
    const other = await addPerson(db, 'Mei');
    const scheduled = await createMeeting(db, { hostId: host.id, title: 'Review', kind: 'scheduled', startsAt: new Date('2027-01-05T10:00:00Z') });
    const instant = await createMeeting(db, { hostId: host.id, title: 'New meeting', kind: 'instant' });
    expect(await scheduledMeetingOf(db, scheduled, other.id)).toBeNull();
    expect(await changeScheduled(db, scheduled, other.id, { title: 'Mine now', startsAt: new Date() })).toBe(false);
    expect(await cancelScheduled(db, scheduled, other.id)).toBe(false);
    expect(await cancelScheduled(db, instant, host.id)).toBe(false);
    expect(await findMeeting(db, scheduled)).toMatchObject({ title: 'Review' });
    expect(await findMeeting(db, instant)).not.toBeNull();
  });
});
