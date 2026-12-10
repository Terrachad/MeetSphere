'use client';

import type { RemoteTrack } from 'livekit-client';
import { useEffect, useRef, type Ref } from 'react';
import { NameTag } from '@/components/NameTag';
import type { RemotePerson } from '@/features/call/useCallRoom';
import type { Rect } from '@/features/call/tile-layout';
import styles from './RemoteTile.module.css';

function useAttached<E extends HTMLMediaElement>(track: RemoteTrack | null) {
  const element = useRef<E>(null);
  useEffect(() => {
    const target = element.current;
    if (!track || !target) return;
    track.attach(target);
    return () => {
      track.detach(target);
    };
  }, [track]);
  return element;
}

/** Someone else in the call: their picture, or their name in the middle when their camera is off. */
export function RemoteTile({ person, rect, voiceRef }: { person: RemotePerson; rect: Rect; voiceRef: Ref<HTMLElement> }) {
  const video = useAttached<HTMLVideoElement>(person.video);
  const audio = useAttached<HTMLAudioElement>(person.audio);
  return (
    <div
      className={styles.tile}
      data-camera={person.cameraOn ? 'on' : 'off'}
      data-person={person.name}
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
    >
      <video ref={video} className={styles.video} autoPlay playsInline muted />
      <audio ref={audio} autoPlay />
      <NameTag name={person.name} size="small" className={styles.tag} voiceRef={voiceRef} />
      {!person.micOn && <span className={styles.muted}>Muted</span>}
    </div>
  );
}
