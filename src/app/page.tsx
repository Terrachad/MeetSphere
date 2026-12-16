import { Home } from '@/features/home/Home';
import { boardEnabled, xdocsOrigin } from '@/server/board';
import { getDb } from '@/server/db';
import { readFocus } from '@/server/focus';
import { previousMeetings, upcomingMeetings } from '@/server/meetings';
import { getViewer } from '@/server/session';

async function meetingsOf(userId: string) {
  const db = await getDb();
  const now = new Date();
  const [upcoming, earlier] = await Promise.all([upcomingMeetings(db, userId, now), previousMeetings(db, userId, now)]);
  return {
    upcoming: upcoming.map((m) => ({ code: m.code, title: m.title, at: m.startsAt.toISOString() })),
    earlier: earlier.map((m) => ({ code: m.code, title: m.title, at: m.joinedAt.toISOString(), host: m.hostName, board: m.board })),
    boards: boardEnabled() ? xdocsOrigin() : null,
  };
}

export default async function HomePage() {
  const [viewer, focus] = await Promise.all([getViewer(), readFocus()]);
  const member = viewer && !viewer.isGuest ? viewer : null;
  return <Home viewer={viewer} meetings={member ? await meetingsOf(member.id) : null} focus={focus} />;
}
