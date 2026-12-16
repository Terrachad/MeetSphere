import type { Metadata } from 'next';
import { cache } from 'react';
import { Notice } from '@/components/Notice';
import { MeetingScreen } from '@/features/meeting/MeetingScreen';
import { guestStep } from '@/lib/guests';
import { splitTitle } from '@/lib/names';
import { isSurfaceLink } from '@/lib/board-links';
import { isMeetingCode } from '@/lib/meeting-code';
import { boardEnabled, xdocsOrigin } from '@/server/board';
import { getDb } from '@/server/db';
import { findMeeting } from '@/server/meetings';
import { getViewer } from '@/server/session';

/** The page and its metadata both ask for the meeting; one query answers both. */
const meetingOf = cache(async (code: string) => findMeeting(await getDb(), code));

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ board?: string | string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const meeting = isMeetingCode(code) ? await meetingOf(code) : null;
  if (!meeting) return { title: `${code} · MeetSphere` };
  // What a pasted link shows: the meeting's own title, and what happens when you open it.
  const description = 'Your camera opens first. Nobody sees you until you join.';
  return { title: `${meeting.title} · MeetSphere`, description, openGraph: { title: meeting.title, description } };
}

export default async function MeetingPage({ params, searchParams }: Props) {
  const [{ code }, { board: asked }] = await Promise.all([params, searchParams]);
  if (!isMeetingCode(code)) return <Notice title={['Broken', 'link']} text="This meeting link isn’t valid." />;

  const [viewer, meeting] = await Promise.all([getViewer(), meetingOf(code)]);
  if (!meeting) return <Notice title={['No such', 'meeting']} text="There’s no meeting with this link." />;

  const title = meeting.kind === 'personal' && meeting.hostId === viewer?.id ? 'Your room' : meeting.title;
  const isHost = meeting.hostId === viewer?.id;
  const board = boardEnabled() ? xdocsOrigin() : null;
  // A call started from an xDocs board opens that board once its host joins; only the host's link counts.
  const startBoard = isHost && board && typeof asked === 'string' && isSurfaceLink(asked, board) ? asked.trim() : null;
  // Without an account you still see your camera first, then give a name to join as a guest.
  return (
    <MeetingScreen
      code={code}
      title={splitTitle(title)}
      guest={guestStep(viewer)}
      isHost={isHost}
      rules={{ askToJoin: meeting.askToJoin, locked: meeting.locked }}
      board={board}
      startBoard={startBoard}
    />
  );
}
