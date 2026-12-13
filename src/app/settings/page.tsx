import type { Metadata } from 'next';
import { Settings } from '@/features/settings/Settings';
import { accountDetails, requireMember } from '@/server/session';

export const metadata: Metadata = { title: 'Your account · MeetSphere' };

export default async function SettingsPage() {
  const viewer = await requireMember('/settings');
  const { email, hasPassword } = await accountDetails(viewer.id);
  return <Settings name={viewer.name} email={email} hasPassword={hasPassword} />;
}
