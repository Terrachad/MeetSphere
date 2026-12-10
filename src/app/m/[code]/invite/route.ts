import { icsInvite } from '@/lib/calendar';
import { isMeetingCode } from '@/lib/meeting-code';
import { getDb } from '@/server/db';
import { findMeeting } from '@/server/meetings';

/** A scheduled meeting as a calendar file. Anyone with the meeting's link can have it, like the link itself. */
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const meeting = isMeetingCode(code) ? await findMeeting(await getDb(), code) : null;
  if (!meeting?.startsAt) return new Response('There’s no scheduled meeting with this link.', { status: 404 });
  const url = new URL(`/m/${code}`, request.url).toString();
  return new Response(icsInvite({ title: meeting.title, startsAt: meeting.startsAt, url }, code), {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': `attachment; filename="${code}.ics"`,
    },
  });
}
