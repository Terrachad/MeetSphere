'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { NameTag } from '@/components/NameTag';
import { useMounted } from '@/components/useMounted';
import { splitName } from '@/lib/names';
import { dayLabel, SCHEDULE_MESSAGES, TITLE_MAX } from '@/lib/schedule-rules';
import { scheduleMeeting } from '@/server/meeting-actions';
import styles from '@/features/auth/AuthForm.module.css';

const pad = (n: number) => String(n).padStart(2, '0');

/** The next half hour on the reader's own clock, as values for date and time inputs. */
function nextHalfHour(now = new Date()): { date: string; time: string } {
  const next = new Date(now);
  next.setMinutes(now.getMinutes() < 30 ? 30 : 60, 0, 0);
  return {
    date: `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`,
    time: `${pad(next.getHours())}:${pad(next.getMinutes())}`,
  };
}

export function ScheduleForm() {
  const router = useRouter();
  const mounted = useMounted();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const suggested = mounted ? nextHalfHour() : { date: '', time: '' };
  const dateValue = date ?? suggested.date;
  const timeValue = time ?? suggested.time;
  const heading: [string, string] = title.trim() ? splitName(title) : ['New', 'meeting'];
  const when = dateValue && timeValue ? new Date(`${dateValue}T${timeValue}`) : null;
  const whenValid = when !== null && !Number.isNaN(when.getTime());

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const startsAt = dateValue && timeValue ? new Date(`${dateValue}T${timeValue}`).toISOString() : '';
    const result = await scheduleMeeting({ title, startsAt });
    if ('error' in result) {
      setError(result.error === 'signed-out' ? 'Sign in to schedule a meeting.' : SCHEDULE_MESSAGES[result.error]);
      setBusy(false);
      return;
    }
    router.push('/');
    router.refresh();
  };

  return (
    <main className={styles.page}>
      <form className={styles.form} onSubmit={submit}>
        <NameTag lines={heading} size="display" as="h1" className={title.trim() ? undefined : styles.placeholder} />
        <div className={styles.fields}>
          <label className={styles.field}>
            <span>Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={TITLE_MAX} required />
          </label>
          <div className={styles.pair}>
            <label className={styles.field}>
              <span>Date</span>
              <input type="date" value={dateValue} onChange={(e) => setDate(e.target.value)} required />
            </label>
            <label className={styles.field}>
              <span>Time</span>
              <input type="time" value={timeValue} onChange={(e) => setTime(e.target.value)} required />
            </label>
          </div>
          <p className={styles.error} role="alert">
            {error}
          </p>
        </div>
        <aside className={styles.aside} aria-label="When">
          <p className={styles.asideLabel}>Starts</p>
          <p className={styles.when}>{mounted && whenValid ? timeValue : '\u00a0'}</p>
          <p className={styles.asideText}>
            {mounted && whenValid ? `${dayLabel(when, new Date())}. ` : ''}
            Booked for an hour in calendars. Once it is scheduled, Home lets you copy its link or add it to Google Calendar
            or Outlook.
          </p>
        </aside>

        <div className={styles.foot}>
          <p className={styles.other}>The link works as soon as it’s made. Share it from Home.</p>
          <button type="submit" className={styles.submit} disabled={busy}>
            <span>Schedule</span>
            <kbd>Enter</kbd>
          </button>
        </div>
      </form>
    </main>
  );
}
