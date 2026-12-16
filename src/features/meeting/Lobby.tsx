'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { BlurIcon, BlurOffIcon, CameraIcon, CameraOffIcon, MicIcon, MicOffIcon } from '@/components/icons';
import { NameTag } from '@/components/NameTag';
import { ToggleButton } from '@/components/ToggleButton';
import { CAMERA_NOTE, useCall } from '@/features/call/CallProvider';
import { blurSupported } from '@/features/call/useLocalMedia';
import { authClient } from '@/lib/auth-client';
import type { GuestStep } from '@/lib/guests';
import { DevicePicker } from './DevicePicker';
import styles from './Lobby.module.css';

const GUEST_NAME_MAX = 60;

export function Lobby({ code, guest }: { code: string; guest: GuestStep }) {
  const asGuest = guest !== null;
  const router = useRouter();
  const { meeting, media, join, bindVoice, setGuestName, yourNameLines } = useCall();
  const [name, setName] = useState('');
  const [nameMissing, setNameMissing] = useState(false);
  if (!meeting) return null;

  const hasMic = Boolean(media.stream?.getAudioTracks().length);
  const hasCamera = Boolean(media.stream?.getVideoTracks().length);

  const enter = async (event: FormEvent) => {
    event.preventDefault();
    if (!asGuest) return void join();
    const given = name.trim();
    if (!given) return setNameMissing(true);
    // The tag shows the name at once; the temporary account is made (or, for someone trying MeetSphere, given
    // its name) while the frame moves, and the call waits for it. If it fails, the page says so.
    setGuestName(given);
    const identity = (async () => {
      if (guest === 'account') {
        const signedIn = await authClient.signIn.anonymous();
        if (signedIn.error) throw new Error(signedIn.error.message);
      }
      const named = await authClient.updateUser({ name: given });
      if (named.error) throw new Error(named.error.message);
      router.refresh();
    })();
    await join(identity);
  };

  return (
    <section className={styles.lobby} aria-label="Before you join">
      {!media.camOn && (
        <div className={styles.you}>
          <NameTag lines={yourNameLines} as="p" className={styles.yourName} voiceRef={bindVoice} />
          <p className={styles.cameraNote}>{media.cameraIssue ? CAMERA_NOTE[media.cameraIssue] : CAMERA_NOTE.off}</p>
        </div>
      )}
      <form className={styles.foot} onSubmit={enter} noValidate>
        <div className={styles.about}>
          <NameTag lines={meeting.title} size="large" as="h1" className={styles.title} voiceRef={bindVoice} />
          <p className={styles.hint}>Only you can see this.</p>
          {asGuest && (
            <div className={styles.guest}>
              <label className={styles.nameField} data-missing={nameMissing}>
                <span>Your name, as people here will see it</span>
                <input
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setNameMissing(false);
                    // The picture above shows the name as it is typed.
                    setGuestName(event.target.value.trim() || null);
                  }}
                  maxLength={GUEST_NAME_MAX}
                  autoComplete="name"
                  autoFocus
                />
              </label>
              {nameMissing && (
                <p className={styles.missing} role="alert">
                  Add your name to join.
                </p>
              )}
              <p className={styles.account}>
                Have an account? <Link href={`/sign-in?next=${encodeURIComponent(`/m/${code}`)}`}>Sign in</Link>
              </p>
            </div>
          )}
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
            {hasCamera && blurSupported() && (
              <ToggleButton
                label="Blur"
                on={media.blur}
                iconOn={<BlurIcon />}
                iconOff={<BlurOffIcon />}
                onToggle={() => media.setBlur(!media.blur)}
              />
            )}
          </div>
          <div className={styles.devices}>
            <DevicePicker
              label="Mic"
              devices={media.devices.mic}
              chosen={media.chosen.mic}
              onChoose={(id) => void media.choose('mic', id)}
            />
            <DevicePicker
              label="Camera"
              devices={media.devices.camera}
              chosen={media.chosen.camera}
              onChoose={(id) => void media.choose('camera', id)}
            />
          </div>
        </div>
        <button type="submit" className={styles.join}>
          <span>Join</span>
          <kbd>Enter</kbd>
        </button>
      </form>
    </section>
  );
}
