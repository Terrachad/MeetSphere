// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Database } from './db';
import { meeting, schema, session, user } from './db/schema';
import { forgetUnusedGuests, GUEST_KEPT_DAYS, sweepGuestsNowAndThen } from './guests';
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
  it(`deletes a temporary account unused for ${GUEST_KEPT_DAYS} days, with the meetings it started`, async () => {
    const db = await freshDatabase();
    const idle = await addPerson(db, { guest: true, made: daysAgo(40), signedInAt: daysAgo(35) });
    const never = await addPerson(db, { guest: true, made: daysAgo(31) });
    await createMeeting(db, { hostId: idle, title: 'New meeting', kind: 'instant' });

    expect(await forgetUnusedGuests(db, NOW)).toBe(2);
    expect(await exists(db, idle)).toBe(false);
    expect(await exists(db, never)).toBe(false);
    expect(await db.select().from(meeting)).toHaveLength(0);
  });

  it('keeps a guest who signed in lately, a new guest, and every member however idle', async () => {
    const db = await freshDatabase();
    const recent = await addPerson(db, { guest: true, made: daysAgo(90), signedInAt: daysAgo(3) });
    const fresh = await addPerson(db, { guest: true, made: daysAgo(2) });
    const member = await addPerson(db, { guest: false, made: daysAgo(400), signedInAt: daysAgo(300) });

    expect(await forgetUnusedGuests(db, NOW)).toBe(0);
    for (const id of [recent, fresh, member]) expect(await exists(db, id)).toBe(true);
  });

  it('sweeps at most once an hour, however many guests arrive', async () => {
    const db = await freshDatabase();
    const first = await addPerson(db, { guest: true, made: daysAgo(60) });
    await sweepGuestsNowAndThen(db, NOW.getTime());
    expect(await exists(db, first)).toBe(false);

    const second = await addPerson(db, { guest: true, made: daysAgo(60) });
    await sweepGuestsNowAndThen(db, NOW.getTime() + 10 * 60_000);
    expect(await exists(db, second)).toBe(true);
    await sweepGuestsNowAndThen(db, NOW.getTime() + 61 * 60_000);
    expect(await exists(db, second)).toBe(false);
  });
});
