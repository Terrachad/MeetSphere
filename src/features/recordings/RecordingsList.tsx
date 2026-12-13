'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AccountBand } from '@/components/AccountBand';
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

export function RecordingsList({ recordings, used, name }: { recordings: RecordingItem[]; used: number; name: string }) {
  return (
    <>
      <AccountBand name={name} here="/recordings" />
      <main className={styles.page}>
        <NameTag lines={['Your', 'recordings']} size="display" as="h1" />
        <p className={styles.usage}>
          Everyone’s recordings share {formatBytes(RECORDING_LIMITS.storageBytes)} and are kept for{' '}
          {RECORDING_LIMITS.keepDays} days. {used > 0 ? `${formatBytes(used)} is in use.` : 'None of it is in use yet.'}
        </p>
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
    </>
  );
}
