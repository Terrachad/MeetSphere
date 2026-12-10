// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Database } from './db';
import { schema, user } from './db/schema';
import { createMeeting, findMeeting, personalRoomCode, upcomingMeetings } from './meetings';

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
