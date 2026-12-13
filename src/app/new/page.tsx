import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Notice } from '@/components/Notice';
import { isSurfaceLink } from '@/lib/board-links';
import { boardEnabled, xdocsOrigin } from '@/server/board';
import { getDb } from '@/server/db';
import { createMeeting } from '@/server/meetings';
import { requireMember } from '@/server/session';

export const metadata: Metadata = { title: 'New meeting · MeetSphere' };

type Props = { searchParams: Promise<{ board?: string | string[] }> };

/**
 * A call started from elsewhere, such as "Start a call" on an xDocs board: a new meeting of yours, and the
 * board it came from opened for everyone once you join. Signed out, you sign in first and come back here.
 */
export default async function NewMeetingPage({ searchParams }: Props) {
  const { board: asked } = await searchParams;
  const board = typeof asked === 'string' ? asked.trim() : undefined;
  const viewer = await requireMember(board ? `/new?${new URLSearchParams({ board })}` : '/new');
  const origin = xdocsOrigin();
  // Without the board set up here, the call still starts, only without the board.
  const withBoard = board && boardEnabled() && origin ? board : undefined;
  if (withBoard && !isSurfaceLink(withBoard, origin!)) {
    return <Notice title={['Not a', 'board']} text="This link doesn’t open a board from xDocs, so no call was started." />;
  }
  const code = await createMeeting(await getDb(), { hostId: viewer.id, title: 'New meeting', kind: 'instant' });
  redirect(withBoard ? `/m/${code}?${new URLSearchParams({ board: withBoard })}` : `/m/${code}`);
}
