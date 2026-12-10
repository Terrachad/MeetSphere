'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { NameTag } from '@/components/NameTag';
import { useMounted } from '@/components/useMounted';
import { formatBytes, RECORDING_LIMITS } from '@/lib/recording-rules';
import { dayLabel } from '@/lib/schedule-rules';
import { formatElapsed } from '@/lib/time';
import { deleteRecording, recordingPlaybackLink } from '@/server/recording-actions';
import styles from './RecordingsList.module.css';

export type RecordingItem = { id: string; meetingCode: string; bytes: number; durationMs: number; createdAt: string };

const CONFIRM_FOR_MS = 3000;

function Row({ item }: { item: RecordingItem }) {
  const router = useRouter();
  const mounted = useMounted();
  const [link, setLink] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const when = new Date(item.createdAt);

  useEffect(() => {
    if (!confirming) return;
    const timer = window.setTimeout(() => setConfirming(false), CONFIRM_FOR_MS);
    return () => window.clearTimeout(timer);
  }, [confirming]);

  const play = async () => setLink(await recordingPlaybackLink(item.id));
  const remove = async () => {
    if (!confirming) return setConfirming(true);
    await deleteRecording(item.id);
    router.refresh();
  };

  return (
    <li className={styles.row} data-recording={item.id}>
      <div className={styles.line}>
        <span className={styles.when}>
          {mounted ? `${dayLabel(when, new Date())}, ${when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })}` : ''}
        </span>
        <span className={styles.meta}>
          {formatElapsed(item.durationMs)} · {formatBytes(item.bytes)} · {item.meetingCode}
        </span>
        <span className={styles.actions}>
          {!link && (
            <button type="button" onClick={() => void play()}>
              Play
            </button>
          )}
          <button type="button" onClick={() => void remove()}>
            {confirming ? 'Click again to delete' : 'Delete'}
          </button>
        </span>
      </div>
      {link && <video className={styles.player} src={link} controls autoPlay playsInline />}
    </li>
  );
}

export function RecordingsList({ recordings, used }: { recordings: RecordingItem[]; used: number }) {
  return (
    <main className={styles.page}>
      <NameTag lines={['Your', 'recordings']} size="display" as="h1" />
      <aside className={styles.usage} aria-label="Storage">
        <p className={styles.used}>{used > 0 ? formatBytes(used) : 'Empty'}</p>
        <p className={styles.usageText}>
          {used > 0 ? 'in use of the ' : 'None in use yet, of the '}
          {formatBytes(RECORDING_LIMITS.storageBytes)} that everyone’s recordings share. Each one is kept for{' '}
          {RECORDING_LIMITS.keepDays} days.
        </p>
      </aside>
      {recordings.length === 0 ? (
        <p className={styles.empty}>No recordings yet. Record a meeting you host, or one you’re alone in.</p>
      ) : (
        <ol className={styles.list}>
          {recordings.map((item) => (
            <Row key={item.id} item={item} />
          ))}
        </ol>
      )}
    </main>
  );
}
