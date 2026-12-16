import type { Metadata } from 'next';
import { Privacy } from '@/features/privacy/Privacy';
import { getViewer } from '@/server/session';

export const metadata: Metadata = {
  title: 'What MeetSphere keeps · MeetSphere',
  description: 'What MeetSphere keeps about you, for how long, and where.',
};

export default async function PrivacyPage() {
  const viewer = await getViewer();
  return <Privacy name={viewer && !viewer.isGuest ? viewer.name : null} />;
}
