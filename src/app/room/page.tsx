import { redirect } from 'next/navigation';
import { getDb } from '@/server/db';
import { personalRoomCode } from '@/server/meetings';
import { requireMember } from '@/server/session';

export default async function PersonalRoomPage() {
  const viewer = await requireMember('/room');
  redirect(`/m/${await personalRoomCode(await getDb(), viewer)}`);
}
