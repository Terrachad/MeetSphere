export const TITLE_MAX = 80;
const GRACE_MS = 5 * 60_000;
const HORIZON_MS = 366 * 24 * 60 * 60_000;

export type ScheduleInput = { title: string; startsAt: string };
export type ScheduleProblem = 'title' | 'when' | 'past' | 'too-far';

/** Checks a meeting to schedule. A few minutes in the past is allowed, for a form filled in slowly. */
export function scheduleProblem(input: ScheduleInput, now: Date): ScheduleProblem | null {
  const title = input.title.trim();
  if (!title || title.length > TITLE_MAX) return 'title';
  const startsAt = new Date(input.startsAt);
  if (Number.isNaN(startsAt.getTime())) return 'when';
  if (startsAt.getTime() < now.getTime() - GRACE_MS) return 'past';
  if (startsAt.getTime() > now.getTime() + HORIZON_MS) return 'too-far';
  return null;
}

export const SCHEDULE_MESSAGES: Record<ScheduleProblem, string> = {
  title: `Give the meeting a title, up to ${TITLE_MAX} characters.`,
  when: 'Pick a date and a time.',
  past: 'That time has already passed.',
  'too-far': 'Meetings can be scheduled up to a year ahead.',
};

/** "Today", "Tomorrow", or a short date, in the reader's own calendar. */
export function dayLabel(when: Date, now: Date, locale?: string): string {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(when) - startOfDay(now)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return when.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
}
