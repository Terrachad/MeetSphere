'use client';

import type { RemoteTrack } from 'livekit-client';
import { useEffect, useRef } from 'react';
import type { Rect } from '@/features/call/tile-layout';
import styles from './ScreenTile.module.css';

type ScreenTileProps = {
  rect: Rect;
  label: string;
  /** Receives the picture element, for drawing the screen into a recording. */
  onVideo?: (element: HTMLVideoElement | null) => void;
} & (
  | { remote: RemoteTrack; local?: never }
  | { local: MediaStreamTrack; remote?: never }
);

/** A shared screen, shown whole rather than cropped, with whose it is. */
export function ScreenTile({ rect, label, remote, local, onVideo }: ScreenTileProps) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    onVideo?.(video.current);
    return () => onVideo?.(null);
  }, [onVideo]);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (remote) {
      remote.attach(element);
      return () => {
        remote.detach(element);
      };
    }
    element.srcObject = new MediaStream([local]);
    return () => {
      element.srcObject = null;
    };
  }, [remote, local]);

  return (
    <figure className={styles.screen} style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}>
      <video ref={video} className={styles.video} autoPlay playsInline muted />
      <figcaption className={styles.label}>{label}</figcaption>
    </figure>
  );
}
