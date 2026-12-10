import { googleCalendarLink, icsInvite } from './calendar';

const invite = { title: 'Design review; Q4, plans', startsAt: new Date('2026-12-14T09:30:00Z'), url: 'https://meetsphere.vo.digital/m/abc-defg-hjk' };

describe('googleCalendarLink', () => {
  it('fills in the title, an hour from the start, and the link', () => {
    const link = new URL(googleCalendarLink(invite));
    expect(link.origin + link.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(link.searchParams.get('text')).toBe('Design review; Q4, plans');
    expect(link.searchParams.get('dates')).toBe('20261214T093000Z/20261214T103000Z');
    expect(link.searchParams.get('details')).toBe(`Join: ${invite.url}`);
  });
});

describe('icsInvite', () => {
  const ics = icsInvite(invite, 'abc-defg-hjk', new Date('2026-12-10T12:00:00Z'));

  it('is one event in UTC, with lines ending the way calendars expect', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('DTSTART:20261214T093000Z\r\n');
    expect(ics).toContain('DTEND:20261214T103000Z\r\n');
    expect(ics).toContain('UID:abc-defg-hjk@meetsphere\r\n');
  });

  it('escapes the characters the format reserves', () => {
    expect(ics).toContain('SUMMARY:Design review\; Q4\\, plans\r\n');
  });

  it('folds long lines at 75 bytes without splitting a letter', () => {
    const long = icsInvite({ ...invite, title: 'Щотижнева зустріч команди дизайну та розробки інтерфейсів' }, 'abc-defg-hjk');
    const encoder = new TextEncoder();
    for (const line of long.split('\r\n')) expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    const summary = long.split('\r\n').filter((line) => line.startsWith('SUMMARY:') || line.startsWith(' ')).join('\r\n');
    expect(summary.replace(/\r\n /g, '')).toBe('SUMMARY:Щотижнева зустріч команди дизайну та розробки інтерфейсів');
  });
});
