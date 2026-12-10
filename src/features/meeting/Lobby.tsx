'use client';

import { CameraIcon, CameraOffIcon, MicIcon, MicOffIcon } from '@/components/icons';
import { NameTag } from '@/components/NameTag';
import { ToggleButton } from '@/components/ToggleButton';
import { useCall } from '@/features/call/CallProvider';
import styles from './Lobby.module.css';

export function Lobby() {
  const { meeting, media, join, bindVoice } = useCall();
  if (!meeting) return null;

  const hasMic = Boolean(media.stream?.getAudioTracks().length);
  const hasCamera = Boolean(media.stream?.getVideoTracks().length);

  return (
    <section className={styles.lobby} aria-label="Before you join">
      <div className={styles.foot}>
        <div className={styles.about}>
          <NameTag lines={meeting.title} size="large" as="h1" voiceRef={bindVoice} />
          <p className={styles.hint}>Only you can see this.</p>
          <div className={styles.toggles}>
            <ToggleButton
              label="Mic"
              on={media.micOn}
              iconOn={<MicIcon />}
              iconOff={<MicOffIcon />}
              onToggle={() => media.setMic(!media.micOn)}
              disabled={!hasMic}
              shortcut="Ctrl D"
            />
            <ToggleButton
              label="Camera"
              on={media.camOn}
              iconOn={<CameraIcon />}
              iconOff={<CameraOffIcon />}
              onToggle={() => media.setCam(!media.camOn)}
              disabled={!hasCamera}
              shortcut="Ctrl E"
            />
          </div>
        </div>
        <button type="button" className={styles.join} onClick={() => void join()}>
          <span>Join</span>
          <kbd>Enter</kbd>
        </button>
      </div>
    </section>
  );
}
