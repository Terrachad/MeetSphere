import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { getAuth } from './auth';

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

/** Hosting needs an account; guests and signed-out visitors are sent to sign in. */
export async function requireMember(returnTo: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);
  return viewer;
}
