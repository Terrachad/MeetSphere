/** How long a scheduled meeting is booked in a calendar. Meetings themselves have no set end. */
export const INVITE_LENGTH_MS = 60 * 60_000;

export type Invite = { title: string; startsAt: Date; url: string };

/** 2026-12-10T15:30:00.000Z as 20261210T153000Z, the form both calendar formats use. */
const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

const endOf = (startsAt: Date) => new Date(startsAt.getTime() + INVITE_LENGTH_MS);

export function googleCalendarLink({ title, startsAt, url }: Invite): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${stamp(startsAt)}/${stamp(endOf(startsAt))}`,
    details: `Join: ${url}`,
    location: url,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

const escapeText = (text: string) =>
  text.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

const encoder = new TextEncoder();

/** The calendar format keeps lines to 75 bytes; longer ones continue on lines that start with a space. */
function fold(line: string): string {
  const lines: string[] = [];
  let current = '';
  let bytes = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > (lines.length === 0 ? 75 : 74)) {
      lines.push(current);
      current = '';
      bytes = 0;
    }
    current += character;
    bytes += size;
  }
  lines.push(current);
  return lines.join('\r\n ');
}

/** A calendar file with one event: the meeting, with its link. Apple Calendar, Outlook and Google all read it. */
export function icsInvite({ title, startsAt, url }: Invite, code: string, now = new Date()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MeetSphere//Meetings//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${code}@meetsphere`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(startsAt)}`,
    `DTEND:${stamp(endOf(startsAt))}`,
    `SUMMARY:${escapeText(title)}`,
    `DESCRIPTION:${escapeText(`Join: ${url}`)}`,
    `URL:${url}`,
    `LOCATION:${escapeText(url)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}
