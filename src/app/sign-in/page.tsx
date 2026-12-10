import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthForm } from '@/features/auth/AuthForm';
import { safeReturnPath } from '@/lib/auth-rules';
import { googleSignInEnabled } from '@/server/auth';
import { getViewer } from '@/server/session';

export const metadata: Metadata = { title: 'Sign in · MeetSphere' };

type Props = { searchParams: Promise<{ next?: string; mode?: string }> };

export default async function SignInPage({ searchParams }: Props) {
  const { next, mode } = await searchParams;
  const returnTo = safeReturnPath(next);
  const viewer = await getViewer();
  // Guests may sign in to turn their visit into an account; only members are sent on.
  if (viewer && !viewer.isGuest) redirect(returnTo);
  return <AuthForm mode={mode === 'create' ? 'create' : 'sign-in'} returnTo={returnTo} googleEnabled={googleSignInEnabled()} />;
}
