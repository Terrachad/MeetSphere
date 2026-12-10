// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Database } from './db';
import { schema, user } from './db/schema';
import { createMeeting, findMeeting, noteJoin, personalRoomCode, previousMeetings, upcomingMeetings } from './meetings';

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
      { code: theirs, title: 'Review', joinedAt: hoursAgo(2), hostName: 'Олена Шевченко' },
      { code: yours, title: 'Standup', joinedAt: hoursAgo(5), hostName: null },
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

  it('shows nobody else’s visits', async () => {
    const you = await addPerson(db, 'Ana Ruiz');
    const other = await addPerson(db, 'Mei');
    await join(await createMeeting(db, { hostId: other.id, title: 'Theirs', kind: 'instant' }), other.id, hoursAgo(1));
    expect(await previousMeetings(db, you.id, now)).toEqual([]);
  });
});
