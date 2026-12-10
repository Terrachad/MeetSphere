// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Database } from './db';
import { schema } from './db/schema';
import { withinLimit } from './rate-limit';

describe('withinLimit', () => {
  let db: Database;
  beforeEach(async () => {
    const pg = drizzle({ client: new PGlite(), schema });
    await migrate(pg, { migrationsFolder: 'drizzle' });
    db = pg as unknown as Database;
  });

  it('allows up to the limit within a window, then refuses', async () => {
    const now = 1_000_000;
    for (let i = 0; i < 3; i++) expect(await withinLimit(db, 'k', 3, 60_000, now + i)).toBe(true);
    expect(await withinLimit(db, 'k', 3, 60_000, now + 10)).toBe(false);
  });

  it('starts counting again once the window has passed', async () => {
    const now = 1_000_000;
    for (let i = 0; i < 4; i++) await withinLimit(db, 'k', 3, 60_000, now);
    expect(await withinLimit(db, 'k', 3, 60_000, now + 60_001)).toBe(true);
  });

  it('counts each key on its own', async () => {
    await withinLimit(db, 'a', 1, 60_000, 0);
    expect(await withinLimit(db, 'b', 1, 60_000, 0)).toBe(true);
    expect(await withinLimit(db, 'a', 1, 60_000, 0)).toBe(false);
  });

  it('holds under simultaneous requests', async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => withinLimit(db, 'burst', 4, 60_000, 5)));
    expect(results.filter(Boolean)).toHaveLength(4);
  });
});
