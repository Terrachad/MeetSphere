'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CameraIcon, CameraOffIcon, LeaveIcon, MicIcon, MicOffIcon, RecordIcon } from '@/components/icons';
import { ToggleButton } from '@/components/ToggleButton';
import { useCall } from '@/features/call/CallProvider';
import { layoutTiles, type Rect } from '@/features/call/tile-layout';
import { formatElapsed } from '@/lib/time';
import styles from './Room.module.css';
import { useRecording } from './useRecording';

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <span className={styles.elapsed}>{formatElapsed(now - since)}</span>;
}

/** Your tile's place in the grid. The camera frame itself is the stage, which travels onto this seat. */
function useSeat(count: number) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [seats, setSeats] = useState<Rect[]>([]);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const measure = () => {
      const { width, height } = grid.getBoundingClientRect();
      setSeats(layoutTiles(count, { x: 0, y: 0, width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [count]);

  return { gridRef, seats };
}

export function Room({ code }: { code: string }) {
  const { phase, meeting, media, joinedAt, leave, seatRef } = useCall();
  const { gridRef, seats } = useSeat(1);
  const recorder = useRecording(code);
  const mine = seats[0];

  if (!meeting) return null;
  const hasMic = Boolean(media.stream?.getAudioTracks().length);
  const hasCamera = Boolean(media.stream?.getVideoTracks().length);

  return (
    <section className={styles.room} data-leaving={phase === 'leaving'} aria-label="Meeting">
      <header className={styles.top}>
        <p className={styles.title}>
          <b>{meeting.title.join(' ')}</b>
          {joinedAt && <Elapsed since={joinedAt} />}
          {recorder.recording && <span className={styles.recording}>Recording</span>}
        </p>
      </header>

      <div ref={gridRef} className={styles.grid}>
        {mine && (
          <div
            ref={seatRef}
            className={styles.seat}
            style={{ left: mine.x, top: mine.y, width: mine.width, height: mine.height }}
          />
        )}
        {mine && (
          <p className={styles.alone} style={{ top: mine.y + mine.height + 14, left: mine.x }}>
            You’re the only one here.
          </p>
        )}
      </div>

      <footer className={styles.controls}>
        <div className={styles.toggles}>
          <ToggleButton
            label="Mic"
            on={media.micOn}
            iconOn={<MicIcon />}
            iconOff={<MicOffIcon />}
            onToggle={() => media.setMic(!media.micOn)}
            disabled={!hasMic}
            shortcut="Ctrl D"
            compact
          />
          <ToggleButton
            label="Camera"
            on={media.camOn}
            iconOn={<CameraIcon />}
            iconOff={<CameraOffIcon />}
            onToggle={() => media.setCam(!media.camOn)}
            disabled={!hasCamera}
            shortcut="Ctrl E"
            compact
          />
          <button
            type="button"
            className={styles.record}
            aria-pressed={recorder.recording}
            onClick={() => void (recorder.recording ? recorder.stop() : recorder.start())}
          >
            <RecordIcon />
            <span className={styles.recordLabel}>
              {recorder.recording && recorder.startedAt ? (
                <>
                  Stop recording <Elapsed since={recorder.startedAt.getTime()} />
                </>
              ) : (
                'Record'
              )}
            </span>
          </button>
        </div>
        <button
          type="button"
          className={styles.leave}
          onClick={async () => {
            // A running recording is saved before the call closes, never lost.
            await recorder.stop();
            await leave();
          }}
        >
          <LeaveIcon size={18} />
          <span>Leave</span>
        </button>
      </footer>
    </section>
  );
}
