import type { Metadata } from 'next';
import { Notice } from '@/components/Notice';
import { MeetingScreen } from '@/features/meeting/MeetingScreen';
import { splitName } from '@/lib/names';
import { isMeetingCode } from '@/lib/meeting-code';
import { boardEnabled, xdocsOrigin } from '@/server/board';
import { getDb } from '@/server/db';
import { findMeeting } from '@/server/meetings';
import { getViewer } from '@/server/session';

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return { title: `${code} · MeetSphere` };
}

export default async function MeetingPage({ params }: Props) {
  const { code } = await params;
  if (!isMeetingCode(code)) return <Notice title={['Broken', 'link']} text="This meeting link isn’t valid." />;

  const [viewer, meeting] = await Promise.all([getViewer(), findMeeting(await getDb(), code)]);
  if (!meeting) return <Notice title={['No such', 'meeting']} text="There’s no meeting with this link." />;

  const title = meeting.kind === 'personal' && meeting.hostId === viewer?.id ? 'Your room' : meeting.title;
  // Without an account you still see your camera first, then give a name to join as a guest.
  return (
    <MeetingScreen
      code={code}
      title={splitName(title)}
      asGuest={!viewer}
      isHost={meeting.hostId === viewer?.id}
      rules={{ askToJoin: meeting.askToJoin, locked: meeting.locked }}
      board={boardEnabled() ? xdocsOrigin() : null}
    />
  );
}
