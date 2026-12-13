'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CalendarIcon, CheckIcon, CopyIcon, PencilIcon } from '@/components/icons';
import { useMounted } from '@/components/useMounted';
import { googleCalendarLink } from '@/lib/calendar';
import { dayLabel } from '@/lib/schedule-rules';
import styles from './Meetings.module.css';

/** `at` is when it starts, or when you last joined it. `host` is set when someone else hosts. */
export type MeetingItem = { code: string; title: string; at: string; host?: string | null };

type View = 'upcoming' | 'earlier';

const EMPTY: Record<View, string> = { upcoming: 'Nothing scheduled.', earlier: 'No meetings yet.' };
const COPIED_FOR_MS = 1400;

function CopyLink({ code, title }: { code: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/m/${code}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), COPIED_FOR_MS);
  };
  return (
    <button type="button" className={styles.copy} onClick={() => void copy()} aria-label={`Copy the link to ${title}`}>
      {copied ? <CheckIcon size={18} /> : <CopyIcon size={18} />}
      <span aria-live="polite">{copied ? 'Copied' : ''}</span>
    </button>
  );
}

/** Google Calendar, filled in; or a calendar file, which Apple Calendar, Outlook and the rest open. */
function AddToCalendar({ item }: { item: MeetingItem }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeIfOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeIfOutside);
    return () => document.removeEventListener('pointerdown', closeIfOutside);
  }, [open]);

  return (
    <span
      ref={root}
      className={styles.calendar}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false);
      }}
    >
      <button
        type="button"
        className={styles.copy}
        aria-expanded={open}
        aria-label={`Add ${item.title} to a calendar`}
        onClick={() => setOpen(!open)}
      >
        <CalendarIcon size={18} />
      </button>
      {open && (
        <span className={styles.menu} role="group" aria-label={`Add ${item.title} to a calendar`}>
          <a
            href={googleCalendarLink({ title: item.title, startsAt: new Date(item.at), url: `${window.location.origin}/m/${item.code}` })}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            Google Calendar
          </a>
          <a href={`/m/${item.code}/invite`} download onClick={() => setOpen(false)}>
            Calendar file (.ics)
          </a>
        </span>
      )}
    </span>
  );
}

/** Your meetings on Home: what's coming up, or the ones you were in. */
export function Meetings({ upcoming, earlier }: { upcoming: MeetingItem[]; earlier: MeetingItem[] }) {
  const mounted = useMounted();
  const [view, setView] = useState<View>(upcoming.length === 0 && earlier.length > 0 ? 'earlier' : 'upcoming');
  const items = view === 'upcoming' ? upcoming : earlier;
  const now = new Date();

  return (
    <section className={styles.meetings} aria-label="Your meetings">
      <div className={styles.head}>
        <div className={styles.views} role="group" aria-label="Show">
          <button type="button" aria-pressed={view === 'upcoming'} onClick={() => setView('upcoming')}>
            Coming up
          </button>
          <button type="button" aria-pressed={view === 'earlier'} onClick={() => setView('earlier')}>
            Earlier
          </button>
        </div>
        <Link href="/schedule">Schedule a meeting</Link>
      </div>
      {items.length === 0 ? (
        <p className={styles.empty}>{EMPTY[view]}</p>
      ) : (
        <ol className={styles.list} aria-label={view === 'upcoming' ? 'Coming up' : 'Earlier'}>
          {items.map((item) => {
            const when = new Date(item.at);
            const day = mounted ? dayLabel(when, now) : '';
            return (
              <li key={item.code} className={styles.row}>
                <Link href={`/m/${item.code}`} className={styles.open}>
                  <time dateTime={item.at} className={styles.time}>
                    {mounted ? when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false }) : ''}
                  </time>
                  <span className={styles.what}>
                    <b>{item.title}</b>
                    <span>{item.host ? `${day} · ${item.host}` : day}</span>
                  </span>
                </Link>
                {view === 'upcoming' && !item.host && (
                  <Link href={`/schedule?code=${item.code}`} className={styles.copy} aria-label={`Change or cancel ${item.title}`}>
                    <PencilIcon size={18} />
                  </Link>
                )}
                {view === 'upcoming' && <AddToCalendar item={item} />}
                <CopyLink code={item.code} title={item.title} />
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
