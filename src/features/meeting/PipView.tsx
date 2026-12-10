'use client';

import type { RemoteTrack } from 'livekit-client';
import { useEffect, useRef } from 'react';
import { CameraIcon, CameraOffIcon, MicIcon, MicOffIcon } from '@/components/icons';
import { NameTag } from '@/components/NameTag';
import { ToggleButton } from '@/components/ToggleButton';
import type { RemotePerson } from '@/features/call/useCallRoom';
import styles from './PipView.module.css';

/** The most people the small window shows; the rest stay in the room. */
const SHOWN = 4;

function Picture({ track, stream, mirrored }: { track?: RemoteTrack | null; stream?: MediaStream | null; mirrored?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (track) {
      track.attach(element);
      return () => {
        track.detach(element);
      };
    }
    element.srcObject = stream ?? null;
  }, [track, stream]);
  return <video ref={video} className={styles.video} data-mirrored={mirrored} autoPlay playsInline muted />;
}

type PipViewProps = {
  people: RemotePerson[];
  yourName: [string, string];
  yourStream: MediaStream | null;
  micOn: boolean;
  camOn: boolean;
  onMic: () => void;
  onCam: () => void;
};

/** The call in the floating window: the first few people, you, and your mic and camera. */
export function PipView({ people, yourName, yourStream, micOn, camOn, onMic, onCam }: PipViewProps) {
  return (
    <main className={styles.view}>
      <div className={styles.grid} data-count={Math.min(people.length, SHOWN) + 1}>
        {people.slice(0, SHOWN).map((person) => (
          <div key={person.id} className={styles.tile} data-person={person.name}>
            {person.cameraOn && <Picture track={person.video} />}
            <NameTag name={person.name} size="small" className={styles.tag} />
          </div>
        ))}
        <div className={styles.tile} data-person="you">
          {camOn && <Picture stream={yourStream} mirrored />}
          <NameTag lines={yourName} size="small" className={styles.tag} />
        </div>
      </div>
      <div className={styles.controls}>
        <ToggleButton label="Mic" on={micOn} iconOn={<MicIcon />} iconOff={<MicOffIcon />} onToggle={onMic} />
        <ToggleButton label="Camera" on={camOn} iconOn={<CameraIcon />} iconOff={<CameraOffIcon />} onToggle={onCam} />
      </div>
    </main>
  );
}
