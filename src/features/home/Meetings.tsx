'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { BoardIcon, CalendarIcon, CheckIcon, CopyIcon, PencilIcon, RemoveIcon } from '@/components/icons';
import { Popover } from '@/components/Popover';
import { useMounted } from '@/components/useMounted';
import { googleCalendarLink } from '@/lib/calendar';
import { dayLabel } from '@/lib/schedule-rules';
import { forgetMeeting, rememberMeeting, type ForgottenVisit } from '@/server/meeting-actions';
import styles from './Meetings.module.css';

/**
 * `at` is when it starts, or when you last joined it. `host` is set when someone else hosts; `board`, when a board
 * from xDocs opened for you in its call.
 */
export type MeetingItem = { code: string; title: string; at: string; host?: string | null; board?: boolean };

type View = 'upcoming' | 'earlier';

const EMPTY: Record<View, string> = { upcoming: 'Nothing scheduled.', earlier: 'No meetings yet.' };
const COPIED_FOR_MS = 1400;
/** How long a removed meeting can still be put back. */
const UNDO_FOR_MS = 6000;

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
  // The menu only opens in the browser, but its links are made with the page, on the server too.
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  return (
    <Popover
      label={<CalendarIcon size={18} />}
      ariaLabel={`Add ${item.title} to a calendar`}
      panelLabel={`Add ${item.title} to a calendar`}
      className={styles.copy}
    >
      <a
        href={googleCalendarLink({ title: item.title, startsAt: new Date(item.at), url: `${origin}/m/${item.code}` })}
        target="_blank"
        rel="noopener noreferrer"
        data-dismiss
      >
        Google Calendar
      </a>
      <a href={`/m/${item.code}/invite`} download data-dismiss>
        Calendar file (.ics)
      </a>
    </Popover>
  );
}

/** Your meetings on Home: what's coming up, or the ones you were in. `boards` is xDocs' address, when calls have boards. */
export function Meetings({ upcoming, earlier, boards }: { upcoming: MeetingItem[]; earlier: MeetingItem[]; boards: string | null }) {
  const mounted = useMounted();
  const [view, setView] = useState<View>(upcoming.length === 0 && earlier.length > 0 ? 'earlier' : 'upcoming');
  const router = useRouter();
  // A meeting taken off Earlier leaves a line in its place, with Undo, for a few seconds.
  const [removed, setRemoved] = useState<{ item: MeetingItem; visit: ForgottenVisit } | null>(null);
  const [gone, setGone] = useState<string[]>([]);
  useEffect(() => {
    if (!removed) return;
    const timer = window.setTimeout(() => setRemoved(null), UNDO_FOR_MS);
    return () => window.clearTimeout(timer);
  }, [removed]);
  const remove = async (item: MeetingItem) => {
    setGone((codes) => [...codes, item.code]);
    const visit = await forgetMeeting(item.code);
    if (!visit) return setGone((codes) => codes.filter((code) => code !== item.code));
    setRemoved({ item, visit });
  };
  const undo = async () => {
    if (!removed) return;
    const { item, visit } = removed;
    setRemoved(null);
    const { ok } = await rememberMeeting(item.code, visit);
    if (ok) setGone((codes) => codes.filter((code) => code !== item.code));
    router.refresh();
  };
  const items = (view === 'upcoming' ? upcoming : earlier).filter((item) => !gone.includes(item.code) || item.code === removed?.item.code);
  const now = new Date();
  // Whether the list runs past its column, so its end can fade to say there is more.
  const list = useRef<HTMLOListElement>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const measure = () => setMore(element.scrollHeight - element.scrollTop - element.clientHeight > 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    element.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', measure);
    };
  }, [items.length, view]);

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
        <ol ref={list} className={styles.list} data-more={more || undefined} aria-label={view === 'upcoming' ? 'Coming up' : 'Earlier'}>
          {items.map((item) => {
            const when = new Date(item.at);
            const day = mounted ? dayLabel(when, now) : '';
            // The row keeps its place and its height while it can still come back: its time, what happened
            // where its title was, and Undo where its actions were.
            if (removed?.item.code === item.code) {
              return (
                <li key={item.code} className={`${styles.row} ${styles.removed}`}>
                  <span className={styles.open}>
                    <time dateTime={item.at} className={styles.time}>
                      {mounted ? when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false }) : ''}
                    </time>
                    <span className={styles.what} role="status">
                      <b>Off your list</b>
                      <span>{item.title}</span>
                    </span>
                  </span>
                  <button type="button" className={styles.undo} onClick={() => void undo()}>
                    Undo
                  </button>
                </li>
              );
            }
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
                {view === 'earlier' && boards && item.board && (
                  // xDocs opens the board last shown in that call, for whoever it let in, and nobody else: a surface
                  // pasted as a link only for 12 hours after it last opened for them, then the meeting's own board.
                  <a
                    href={`${boards}/meeting/${item.code}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.copy}
                    aria-label={`Open the board from ${item.title}`}
                  >
                    <BoardIcon size={18} />
                  </a>
                )}
                <CopyLink code={item.code} title={item.title} />
                {view === 'earlier' && (
                  <button type="button" className={styles.copy} aria-label={`Remove ${item.title} from your list`} onClick={() => void remove(item)}>
                    <RemoveIcon size={18} />
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
