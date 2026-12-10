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
  if (await getViewer()) redirect(returnTo);
  return <AuthForm mode={mode === 'create' ? 'create' : 'sign-in'} returnTo={returnTo} googleEnabled={googleSignInEnabled()} />;
}
