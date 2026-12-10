import { redirect } from 'next/navigation';
import { getDb } from '@/server/db';
import { personalRoomCode } from '@/server/meetings';
import { requireViewer } from '@/server/session';

export default async function PersonalRoomPage() {
  const viewer = await requireViewer('/room');
  redirect(`/m/${await personalRoomCode(await getDb(), viewer)}`);
}
