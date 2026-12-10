import { Home } from '@/features/home/Home';
import { getDb } from '@/server/db';
import { readFocus } from '@/server/focus';
import { personalRoomCode, previousMeetings, upcomingMeetings } from '@/server/meetings';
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
  const [viewer, focus] = await Promise.all([getViewer(), readFocus()]);
  const member = viewer && !viewer.isGuest ? viewer : null;
  const [meetings, room] = member
    ? await Promise.all([meetingsOf(member.id), personalRoomCode(await getDb(), member)])
    : [null, null];
  return <Home viewer={viewer} meetings={meetings} room={room} focus={focus} />;
}
