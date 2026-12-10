'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CheckIcon, CopyIcon } from '@/components/icons';
import { useMounted } from '@/components/useMounted';
import { dayLabel } from '@/lib/schedule-rules';
import styles from './Upcoming.module.css';

export type UpcomingItem = { code: string; title: string; startsAt: string };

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

export function Upcoming({ meetings }: { meetings: UpcomingItem[] }) {
  const mounted = useMounted();
  const now = new Date();
  return (
    <section className={styles.upcoming} aria-labelledby="upcoming-heading">
      <h2 id="upcoming-heading" className={styles.head}>
        <span>Coming up</span>
        <Link href="/schedule">Schedule a meeting</Link>
      </h2>
      {meetings.length === 0 ? (
        <p className={styles.empty}>Nothing scheduled.</p>
      ) : (
        <ol className={styles.list}>
          {meetings.map((item) => {
            const when = new Date(item.startsAt);
            return (
              <li key={item.code} className={styles.row}>
                <Link href={`/m/${item.code}`} className={styles.open}>
                  <time dateTime={item.startsAt} className={styles.time}>
                    {mounted ? when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false }) : ''}
                  </time>
                  <span className={styles.what}>
                    <b>{item.title}</b>
                    <span>{mounted ? dayLabel(when, now) : ''}</span>
                  </span>
                </Link>
                <CopyLink code={item.code} title={item.title} />
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
