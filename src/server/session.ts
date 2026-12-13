import 'server-only';
import { and, eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { getAuth } from './auth';
import { getDb } from './db';
import { account, user } from './db/schema';

/** A guest joined a meeting with just a name; members signed up. */
export type Viewer = { id: string; name: string; isGuest: boolean };

export const getViewer = cache(async (): Promise<Viewer | null> => {
  // Reading the request first keeps every page that asks this out of the build-time prerender,
  // so the build never opens the database.
  const requestHeaders = await headers();
  const auth = await getAuth();
  const result = await auth.api.getSession({ headers: requestHeaders });
  return result ? { id: result.user.id, name: result.user.name, isGuest: Boolean(result.user.isAnonymous) } : null;
});

/** What your settings show: the email you sign in with, and whether you have a password to change. */
export async function accountDetails(userId: string): Promise<{ email: string; hasPassword: boolean }> {
  const db = await getDb();
  const [row] = await db.select({ email: user.email }).from(user).where(eq(user.id, userId)).limit(1);
  const [password] = await db
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')))
    .limit(1);
  return { email: row?.email ?? '', hasPassword: Boolean(password) };
}

/** Hosting needs an account; guests and signed-out visitors are sent to sign in. */
export async function requireMember(returnTo: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);
  return viewer;
}
