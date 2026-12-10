import { Home } from '@/features/home/Home';
import { getDb } from '@/server/db';
import { previousMeetings, upcomingMeetings } from '@/server/meetings';
import { getViewer } from '@/server/session';

async function meetingsOf(userId: string) {
  const db = await getDb();
  const now = new Date();
  const [upcoming, earlier] = await Promise.all([upcomingMeetings(db, userId, now), previousMeetings(db, userId, now)]);
  return {
    upcoming: upcoming.map((m) => ({ code: m.code, title: m.title, at: m.startsAt.toISOString() })),
    earlier: earlier.map((m) => ({ code: m.code, title: m.title, at: m.joinedAt.toISOString(), host: m.hostName })),
  };
}

export default async function HomePage() {
  const viewer = await getViewer();
  const member = viewer && !viewer.isGuest ? viewer : null;
  return <Home viewer={viewer} meetings={member ? await meetingsOf(member.id) : null} />;
}
