import { dayLabel, scheduleProblem, TITLE_MAX } from './schedule-rules';

const now = new Date(2026, 11, 10, 9, 0);
const at = (h: number, m = 0, day = 10) => new Date(2026, 11, day, h, m).toISOString();

describe('scheduleProblem', () => {
  it('accepts a titled meeting later today', () => {
    expect(scheduleProblem({ title: 'Product review', startsAt: at(11) }, now)).toBeNull();
  });

  it('needs a title, and not an endless one', () => {
    expect(scheduleProblem({ title: '   ', startsAt: at(11) }, now)).toBe('title');
    expect(scheduleProblem({ title: 'x'.repeat(TITLE_MAX + 1), startsAt: at(11) }, now)).toBe('title');
  });

  it('allows a few minutes in the past, not more', () => {
    expect(scheduleProblem({ title: 'Standup', startsAt: at(8, 57) }, now)).toBeNull();
    expect(scheduleProblem({ title: 'Standup', startsAt: at(8, 30) }, now)).toBe('past');
  });

  it('refuses a missing time and anything over a year out', () => {
    expect(scheduleProblem({ title: 'Standup', startsAt: 'not a date' }, now)).toBe('when');
    expect(scheduleProblem({ title: 'Standup', startsAt: new Date(2028, 0, 1).toISOString() }, now)).toBe('too-far');
  });
});

describe('dayLabel', () => {
  it('names today and tomorrow, then gives the date', () => {
    expect(dayLabel(new Date(2026, 11, 10, 23, 0), now, 'en-GB')).toBe('Today');
    expect(dayLabel(new Date(2026, 11, 11, 0, 30), now, 'en-GB')).toBe('Tomorrow');
    expect(dayLabel(new Date(2026, 11, 14, 10, 0), now, 'en-GB')).toBe('Mon 14 Dec');
  });

  it('names yesterday for earlier meetings, then gives the date', () => {
    expect(dayLabel(new Date(2026, 11, 9, 0, 10), now, 'en-GB')).toBe('Yesterday');
    expect(dayLabel(new Date(2026, 11, 7, 18, 0), now, 'en-GB')).toBe('Mon 7 Dec');
  });
});
