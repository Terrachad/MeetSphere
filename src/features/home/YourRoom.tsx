'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CheckIcon, CopyIcon } from '@/components/icons';
import { NameTag } from '@/components/NameTag';
import { useMounted } from '@/components/useMounted';
import { peopleInYourRoom } from '@/server/meeting-actions';
import styles from './YourRoom.module.css';

const COPIED_FOR_MS = 1400;
/** How often Home looks again at who is in your room, while you are looking at Home. */
const PRESENCE_CHECK_MS = 20_000;

function presence(people: number) {
  if (people === 0) return 'Nobody is in it right now.';
  return people === 1 ? 'Someone is in it now.' : `${people} people are in it now.`;
}

/** Who is in your room, asked after the page has loaded and again while it is in view. */
function usePeopleInYourRoom(active: boolean) {
  const [people, setPeople] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    let current = true;
    const look = () => {
      if (document.visibilityState !== 'visible') return;
      void peopleInYourRoom()
        .then((count) => current && count !== null && setPeople(count))
        .catch(() => undefined);
    };
    look();
    const timer = window.setInterval(look, PRESENCE_CHECK_MS);
    document.addEventListener('visibilitychange', look);
    return () => {
      current = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [active]);
  return people;
}

/**
 * Your own room: a link that never changes, and whether anyone is in it now. Someone in it means a call
 * is live there, so it gets the point. Signed out, it says what an account would give you.
 */
export function YourRoom({ code }: { code: string | null }) {
  const mounted = useMounted();
  const people = usePeopleInYourRoom(code !== null);
  const [copied, setCopied] = useState(false);

  if (!code) {
    return (
      <div className={styles.room}>
        <NameTag lines={['Your', 'room']} size="large" as="p" className={styles.waiting} />
        <p className={styles.status}>
          Every account has a room whose link never changes, for the people you meet most.{' '}
          <Link href="/sign-in?mode=create">Create one</Link>
        </p>
      </div>
    );
  }

  const copy = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/m/${code}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), COPIED_FOR_MS);
  };

  return (
    <div className={styles.room}>
      <Link href={`/m/${code}`} className={styles.open} aria-label="Open your room">
        <NameTag lines={['Your', 'room']} size="large" as="span" />
      </Link>
      <p className={styles.status} data-live={Boolean(people)} data-known={people !== null} aria-live="polite">
        {Boolean(people) && <i aria-hidden="true" />}
        {presence(people ?? 0)}
      </p>
      <div className={styles.link}>
        <span>{mounted ? `${window.location.host}/m/${code}` : `/m/${code}`}</span>
        <button type="button" onClick={() => void copy()} aria-label="Copy the link to your room">
          {copied ? <CheckIcon size={18} /> : <CopyIcon size={18} />}
          <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
    </div>
  );
}
