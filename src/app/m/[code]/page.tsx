import type { Metadata } from 'next';
import Link from 'next/link';
import { MeetingScreen } from '@/features/meeting/MeetingScreen';
import { splitName } from '@/lib/names';
import { isMeetingCode } from '@/lib/meeting-code';
import { getDb } from '@/server/db';
import { findMeeting } from '@/server/meetings';
import { getViewer } from '@/server/session';
import styles from './page.module.css';

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return { title: `${code} · MeetSphere` };
}

function Notice({ text }: { text: string }) {
  return (
    <main className={styles.notice}>
      <p>{text}</p>
      <Link href="/">Back to start</Link>
    </main>
  );
}

export default async function MeetingPage({ params }: Props) {
  const { code } = await params;
  if (!isMeetingCode(code)) return <Notice text="This meeting link isn’t valid." />;

  const [viewer, meeting] = await Promise.all([getViewer(), findMeeting(await getDb(), code)]);
  if (!meeting) return <Notice text="There’s no meeting with this link." />;

  const title = meeting.kind === 'personal' && meeting.hostId === viewer?.id ? 'Your room' : meeting.title;
  // Without an account you still see your camera first, then give a name to join as a guest.
  return <MeetingScreen code={code} title={splitName(title)} asGuest={!viewer} isHost={meeting.hostId === viewer?.id} />;
}
