import { Home } from '@/features/home/Home';
import { getDb } from '@/server/db';
import { upcomingMeetings } from '@/server/meetings';
import { getViewer } from '@/server/session';

export default async function HomePage() {
  const viewer = await getViewer();
  const member = viewer && !viewer.isGuest ? viewer : null;
  const upcoming = member ? await upcomingMeetings(await getDb(), member.id, new Date()) : null;
  return (
    <Home
      viewer={viewer}
      upcoming={upcoming?.map((m) => ({ code: m.code, title: m.title, startsAt: m.startsAt.toISOString() })) ?? null}
    />
  );
}
