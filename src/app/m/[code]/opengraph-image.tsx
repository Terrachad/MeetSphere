import { isMeetingCode } from '@/lib/meeting-code';
import { splitTitle } from '@/lib/names';
import { getDb } from '@/server/db';
import { findMeeting } from '@/server/meetings';
import { previewImage, PREVIEW_SIZE } from '@/server/preview-image';

export const size = PREVIEW_SIZE;
export const contentType = 'image/png';
export const alt = 'A MeetSphere meeting';

/** A meeting's link shows the meeting's own title, set as its lobby sets it. */
export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const meeting = isMeetingCode(code) ? await findMeeting(await getDb(), code) : null;
  if (!meeting) return previewImage(['No such', 'meeting'], 'There’s no meeting with this link.');
  return previewImage(splitTitle(meeting.title), 'Your camera opens first. Nobody sees you until you join.');
}
