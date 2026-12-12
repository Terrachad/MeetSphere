'use client';

import type { RemoteTrack } from 'livekit-client';
import { useEffect, useRef, useState } from 'react';
import type { Rect } from '@/features/call/tile-layout';
import { useFullScreenOf } from './useFullScreen';
import styles from './ScreenTile.module.css';

type ScreenTileProps = {
  rect: Rect;
  label: string;
  /** Receives the picture element, for drawing the screen into a recording. */
  onVideo?: (element: HTMLVideoElement | null) => void;
  /** Receives the screen's shape, width over height, whenever it is known or changes. */
  onShape: (aspect: number) => void;
} & (
  | { remote: RemoteTrack; local?: never }
  | { local: MediaStreamTrack; remote?: never }
);

/**
 * A shared screen, shown whole rather than cropped, with whose it is. It can go full screen on its own,
 * from its corner or with a double click, to read small text.
 */
export function ScreenTile({ rect, label, remote, local, onVideo, onShape }: ScreenTileProps) {
  const video = useRef<HTMLVideoElement>(null);
  const figure = useRef<HTMLElement>(null);
  const full = useFullScreenOf(figure, video, rect.width >= rect.height);
  // On a touch screen the corner tab shows after a tap, so it never sits on what is shared.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    onVideo?.(video.current);
    return () => onVideo?.(null);
  }, [onVideo]);

  // A shared window can be resized while it is shared.
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const report = () => element.videoHeight > 0 && onShape(element.videoWidth / element.videoHeight);
    element.addEventListener('loadedmetadata', report);
    element.addEventListener('resize', report);
    return () => {
      element.removeEventListener('loadedmetadata', report);
      element.removeEventListener('resize', report);
    };
  }, [onShape]);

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
    <figure
      ref={figure}
      className={styles.screen}
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
      data-touched={touched}
      onClick={(event) => {
        if (!(event.target as Element).closest('button')) setTouched(!touched);
      }}
      onDoubleClick={full.supported ? full.toggle : undefined}
    >
      <video ref={video} className={styles.video} autoPlay playsInline muted />
      <figcaption className={styles.label}>{label}</figcaption>
      {full.supported && (
        <button type="button" className={styles.full} aria-pressed={full.on} onClick={full.toggle}>
          {full.on ? 'Exit full screen' : 'Full screen'}
        </button>
      )}
    </figure>
  );
}
