'use client';

import type { RemoteTrack } from 'livekit-client';
import { useEffect, useRef, useState, type Ref } from 'react';
import { MicOffIcon } from '@/components/icons';
import { NameTag } from '@/components/NameTag';
import type { RemotePerson } from '@/features/call/useCallRoom';
import type { Rect } from '@/features/call/tile-layout';
import { tileVars } from '@/features/call/tile-scale';
import { muteParticipant } from '@/server/meeting-actions';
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

type Speaker = HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };

/**
 * Someone's voice. It plays whether or not their tile is on screen, through the speaker you chose, or the
 * system's own until you choose one.
 */
export function RemoteVoice({ track, speaker }: { track: RemoteTrack | null; speaker: string | null }) {
  const audio = useAttached<HTMLAudioElement>(track);
  useEffect(() => {
    const element = audio.current as Speaker | null;
    if (element?.setSinkId && speaker !== null) void element.setSinkId(speaker).catch(() => undefined);
  }, [audio, speaker, track]);
  return <audio ref={audio} autoPlay />;
}

type RemoteTileProps = {
  person: RemotePerson;
  rect: Rect;
  voiceRef: Ref<HTMLElement>;
  hostOf?: string;
  /** Receives the picture element, for drawing this person into a recording. */
  onVideo?: (element: HTMLVideoElement | null) => void;
  /** This person's place among raised hands, when more than one is up. */
  handPlace?: number;
  /** Talking now: their name grows a little while their bar fills. */
  speaking?: boolean;
  /** Pinned to the big frame, on your screen only. */
  pinned: boolean;
  /** Missing when the layout pins nobody, as Tiles doesn't. */
  onPin?: (pin: boolean) => void;
  /** For the host: takes this person out of the call, with a way to let them back in. */
  onRemove?: () => void;
  /** The top corner its states and controls sit in: the left when your floating tile covers the right. */
  corner?: 'left' | 'right';
};

/**
 * Someone else in the call: their picture, or their name in the middle when their camera is off.
 * `hostOf` is the meeting code when you host it, which shows your controls for this person. A double
 * click pins them, or unpins them.
 */
export function RemoteTile({
  person,
  rect,
  voiceRef,
  hostOf,
  onVideo,
  handPlace,
  speaking = false,
  pinned,
  onPin,
  onRemove,
  corner = 'right',
}: RemoteTileProps) {
  const video = useAttached<HTMLVideoElement>(person.video);
  useEffect(() => {
    onVideo?.(video.current);
    return () => onVideo?.(null);
  }, [onVideo, video]);
  // A phone held upright sends a tall picture. Cut to a wide tile it would lose most of the face, so it is
  // shown whole there instead.
  const [upright, setUpright] = useState(false);
  // On a touch screen the tile's controls show after a tap on it, and go with the next one.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const measure = () => element.videoHeight > 0 && setUpright(element.videoHeight > element.videoWidth);
    element.addEventListener('loadedmetadata', measure);
    element.addEventListener('resize', measure);
    return () => {
      element.removeEventListener('loadedmetadata', measure);
      element.removeEventListener('resize', measure);
    };
  }, [video]);
  return (
    <div
      className={styles.tile}
      data-camera={person.cameraOn ? 'on' : 'off'}
      data-whole={upright && rect.width > rect.height}
      data-touched={touched}
      data-speaking={speaking}
      data-muted={!person.micOn}
      data-corner={corner}
      onClick={(event) => {
        if (!(event.target as Element).closest('button')) setTouched(!touched);
      }}
      data-person={person.name}
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, ...tileVars(rect) }}
      onDoubleClick={(event) => {
        if (onPin && !(event.target as Element).closest('button')) onPin(!pinned);
      }}
    >
      <video ref={video} className={styles.video} autoPlay playsInline muted />
      <NameTag name={person.name} className={styles.tag} voiceRef={voiceRef} muted={!person.micOn} />
      {/* The tile's top corner says what the name can't; the controls take the corner while you point at it. */}
      <div className={styles.corner}>
        <span className={styles.states}>
          {person.handRaised && <span>Hand raised{handPlace ? ` · ${handPlace}` : ''}</span>}
          {person.weak && (
            <span className={styles.dim}>
              Weak<span className={styles.long}> connection</span>
            </span>
          )}
          {!person.micOn && <MicOffIcon size={16} className={styles.dim} aria-hidden={false} aria-label="Muted" role="img" />}
        </span>
        {(onPin || hostOf) && (
          <span className={styles.controls}>
            {onPin && (
              <button type="button" aria-pressed={pinned} onClick={() => onPin(!pinned)}>
                {pinned ? 'Unpin' : 'Pin'}
              </button>
            )}
            {hostOf && person.micOn && (
              <button
                type="button"
                className={styles.host}
                onClick={() => void muteParticipant(hostOf, person.id).catch(() => undefined)}
              >
                Mute
              </button>
            )}
            {hostOf && (
              <button
                type="button"
                className={styles.host}
                onClick={onRemove}
              >
                Remove
              </button>
            )}
          </span>
        )}
      </div>
    </div>
  );
}
