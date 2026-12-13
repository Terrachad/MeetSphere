'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { AccountBand } from '@/components/AccountBand';
import { NameTag } from '@/components/NameTag';
import { useMounted } from '@/components/useMounted';
import { splitTitle } from '@/lib/names';
import { SCHEDULE_MESSAGES, TITLE_MAX } from '@/lib/schedule-rules';
import { cancelMeeting, changeMeeting, scheduleMeeting } from '@/server/meeting-actions';
import styles from '@/features/auth/AuthForm.module.css';

const pad = (n: number) => String(n).padStart(2, '0');

/** A moment on the reader's own clock, as values for date and time inputs. */
const inputValues = (at: Date) => ({
  date: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`,
  time: `${pad(at.getHours())}:${pad(at.getMinutes())}`,
});

/** The next half hour, which a new meeting suggests. */
function nextHalfHour(now = new Date()): { date: string; time: string } {
  const next = new Date(now);
  next.setMinutes(now.getMinutes() < 30 ? 30 : 60, 0, 0);
  return inputValues(next);
}

const CONFIRM_FOR_MS = 3000;

type Editing = { code: string; title: string; startsAt: string };

export function ScheduleForm({ name, editing }: { name: string; editing?: Editing }) {
  const router = useRouter();
  const mounted = useMounted();
  const [title, setTitle] = useState(editing?.title ?? '');
  // Cancelling takes a second press within a few seconds.
  const [cancelling, setCancelling] = useState(false);
  useEffect(() => {
    if (!cancelling) return;
    const timer = window.setTimeout(() => setCancelling(false), CONFIRM_FOR_MS);
    return () => window.clearTimeout(timer);
  }, [cancelling]);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const suggested = !mounted ? { date: '', time: '' } : editing ? inputValues(new Date(editing.startsAt)) : nextHalfHour();
  const dateValue = date ?? suggested.date;
  const timeValue = time ?? suggested.time;
  const heading: [string, string] = title.trim() ? splitTitle(title) : ['New', 'meeting'];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const startsAt = dateValue && timeValue ? new Date(`${dateValue}T${timeValue}`).toISOString() : '';
    const result = editing ? await changeMeeting(editing.code, { title, startsAt }) : await scheduleMeeting({ title, startsAt });
    if ('error' in result) {
      setError(
        result.error === 'signed-out'
          ? 'Sign in to schedule a meeting.'
          : result.error === 'not-found'
            ? 'This meeting is gone: it was cancelled, or it isn’t yours.'
            : SCHEDULE_MESSAGES[result.error],
      );
      setBusy(false);
      return;
    }
    router.push('/');
    router.refresh();
  };

  const cancel = async () => {
    if (!editing) return;
    if (!cancelling) return setCancelling(true);
    setBusy(true);
    await cancelMeeting(editing.code);
    router.push('/');
    router.refresh();
  };

  return (
    <>
      <AccountBand name={name} />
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
          <div className={styles.foot}>
            {editing ? (
              <p className={styles.other}>
                Its link stays the same.
                <button type="button" onClick={() => void cancel()} disabled={busy}>
                  {cancelling ? 'Click again to cancel it' : 'Cancel the meeting'}
                </button>
              </p>
            ) : (
              <p className={styles.other}>The link works as soon as it’s made. Share it from Home.</p>
            )}
            <button type="submit" className={styles.submit} disabled={busy}>
              <span>{editing ? 'Save' : 'Schedule'}</span>
              <kbd>Enter</kbd>
            </button>
          </div>
        </form>
      </main>
    </>
  );
}
