// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { admissionOf, admit, answer, setRules, startAfresh, turnAway, waitingFor } from './admission';
import type { Database } from './db';
import { schema, user } from './db/schema';
import { createMeeting, findMeeting } from './meetings';

async function freshDatabase(): Promise<Database> {
  const db = drizzle({ client: new PGlite(), schema });
  await migrate(db, { migrationsFolder: 'drizzle' });
  return db as unknown as Database;
}

async function addPerson(db: Database, name: string) {
  const id = crypto.randomUUID();
  await db.insert(user).values({ id, name, email: `${id}@example.test` });
  return id;
}

describe('admission', () => {
  const now = new Date('2026-12-10T15:00:00Z');
  let db: Database;
  let host: string;
  let code: string;
  const rules = async () => (await findMeeting(db, code))!;

  beforeEach(async () => {
    db = await freshDatabase();
    host = await addPerson(db, 'Ana Ruiz');
    code = await createMeeting(db, { hostId: host, title: 'Design review', kind: 'instant' });
  });

  it('lets everyone straight in by default', async () => {
    const guest = await addPerson(db, 'Mei');
    expect(await admit(db, await rules(), guest, now)).toEqual({ admission: 'in', knocked: false });
  });

  it('with ask to join on, knocks once, waits, and goes in when the host says yes', async () => {
    const meeting = await rules();
    await setRules(db, meeting.id, { askToJoin: true });
    const guest = await addPerson(db, 'Олена Шевченко');

    expect(await admit(db, await rules(), guest, now)).toEqual({ admission: 'waiting', knocked: true });
    expect(await admit(db, await rules(), guest, now)).toEqual({ admission: 'waiting', knocked: false });
    expect(await waitingFor(db, meeting.id)).toEqual([{ id: guest, name: 'Олена Шевченко' }]);

    await answer(db, meeting.id, guest, true);
    expect(await admissionOf(db, await rules(), guest)).toBe('in');
    expect(await waitingFor(db, meeting.id)).toEqual([]);
  });

  it('keeps out someone the host refused', async () => {
    const meeting = await rules();
    await setRules(db, meeting.id, { askToJoin: true });
    const guest = await addPerson(db, 'Mei');
    await admit(db, await rules(), guest, now);
    await answer(db, meeting.id, guest, false);
    expect(await admit(db, await rules(), guest, now)).toEqual({ admission: 'refused', knocked: false });
  });

  it('locked keeps everyone new out, but not people already let in, and never the host', async () => {
    const meeting = await rules();
    const earlier = await addPerson(db, 'Mei');
    await admit(db, await rules(), earlier, now);
    await setRules(db, meeting.id, { locked: true });

    const late = await addPerson(db, 'Late');
    expect((await admit(db, await rules(), late, now)).admission).toBe('locked');
    expect((await admit(db, await rules(), earlier, now)).admission).toBe('in');
    expect((await admit(db, await rules(), host, now)).admission).toBe('in');
  });

  it('turning ask to join off lets in whoever was waiting', async () => {
    const meeting = await rules();
    await setRules(db, meeting.id, { askToJoin: true });
    const guest = await addPerson(db, 'Mei');
    await admit(db, await rules(), guest, now);
    await setRules(db, meeting.id, { askToJoin: false });
    expect(await admissionOf(db, await rules(), guest)).toBe('in');
    expect((await admit(db, await rules(), guest, now)).admission).toBe('in');
  });

  it('starts a new call unlocked and forgetting who was let in or refused, but keeps who is waiting', async () => {
    const meeting = await rules();
    const refused = await addPerson(db, 'Refused');
    const waiting = await addPerson(db, 'Waiting');
    await setRules(db, meeting.id, { askToJoin: true });
    await admit(db, await rules(), refused, now);
    await answer(db, meeting.id, refused, false);
    await admit(db, await rules(), waiting, now);
    await setRules(db, meeting.id, { locked: true });

    await startAfresh(db, meeting.id);
    expect((await rules()).locked).toBe(false);
    expect((await rules()).askToJoin).toBe(true);
    expect(await waitingFor(db, meeting.id)).toEqual([{ id: waiting, name: 'Waiting' }]);
    expect((await admit(db, await rules(), refused, now)).admission).toBe('waiting');
  });

  it('keeps someone taken out of the call from coming back into it', async () => {
    const meeting = await rules();
    const guest = await addPerson(db, 'Mei');
    await admit(db, await rules(), guest, now);
    await turnAway(db, meeting.id, guest, now);
    expect((await admit(db, await rules(), guest, now)).admission).toBe('refused');
  });

  it('only answers someone who is waiting', async () => {
    const meeting = await rules();
    const guest = await addPerson(db, 'Mei');
    await admit(db, await rules(), guest, now);
    await answer(db, meeting.id, guest, false);
    expect((await admit(db, await rules(), guest, now)).admission).toBe('in');
  });
});
