import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { getAuth } from './auth';

export type Viewer = { id: string; name: string };

export const getViewer = cache(async (): Promise<Viewer | null> => {
  // Reading the request first keeps every page that asks this out of the build-time prerender,
  // so the build never opens the database.
  const requestHeaders = await headers();
  const auth = await getAuth();
  const result = await auth.api.getSession({ headers: requestHeaders });
  return result ? { id: result.user.id, name: result.user.name } : null;
});

export async function requireViewer(returnTo: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);
  return viewer;
}
