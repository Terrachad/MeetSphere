'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AccountBand } from '@/components/AccountBand';
import { FocusSwitch } from '@/components/FocusSwitch';
import { ArrowRightIcon } from '@/components/icons';
import { NameTag } from '@/components/NameTag';
import { useCall } from '@/features/call/CallProvider';
import { authClient } from '@/lib/auth-client';
import { parseMeetingCode } from '@/lib/meeting-code';
import { startInstantMeeting } from '@/server/meeting-actions';
import type { Viewer } from '@/server/session';
import { Clock } from './Clock';
import { Meetings, type MeetingItem } from './Meetings';
import styles from './Home.module.css';

async function newMeetingCode(): Promise<string> {
  const result = await startInstantMeeting();
  if ('error' in result) throw new Error(result.error);
  return result.code;
}

type HomeProps = {
  viewer: Viewer | null;
  /** `boards` is xDocs' address, when calls have boards. */
  meetings: { upcoming: MeetingItem[]; earlier: MeetingItem[]; boards: string | null } | null;
  /** Black and white when on, colour when off. */
  focus: boolean;
};

export function Home({ viewer, meetings, focus }: HomeProps) {
  const router = useRouter();
  const member = viewer && !viewer.isGuest ? viewer : null;
  const { phase, open } = useCall();
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState(false);
  // Starting can fail (no connection, too many at once): Home says so when the call closes back to it.
  const [startFailed, setStartFailed] = useState(false);

  // Anyone can try it: signed out, a temporary account is made first, and the lobby asks for a name. An account
  // is asked for only to keep things: schedule, your room, recordings.
  const startMeeting = () => {
    // The meeting is created while the camera prompt is up, so the server never holds up the opening.
    setStartFailed(false);
    const code = (async () => {
      // Home may still show the visit before a temporary account was made: ask the session, not the page.
      if (!viewer && !(await authClient.getSession()).data) {
        const signedIn = await authClient.signIn.anonymous();
        if (signedIn.error) throw new Error(signedIn.error.message);
      }
      return newMeetingCode();
    })();
    code.catch(() => setStartFailed(true));
    void open({ title: ['New', 'meeting'], code });
  };

  const joinMeeting = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseMeetingCode(code);
    setCodeError(!parsed);
    if (parsed) router.push(`/m/${parsed}`);
  };

  return (
    <main className={styles.home} data-leaving={phase !== 'idle' && phase !== 'opening'} inert={phase !== 'idle' && phase !== 'opening'}>
      <AccountBand name={member?.name ?? null} />

      <section className={styles.lead}>
        <button
          type="button"
          className={styles.start}
          onClick={startMeeting}
          disabled={phase !== 'idle'}
          aria-label="Start a meeting"
        >
          <NameTag lines={['Start a', 'meeting']} size="display" as="span" />
        </button>
        <p className={styles.sub} aria-live="polite">
          {phase === 'opening'
            ? 'Allow your camera and microphone to continue.'
            : startFailed
              ? 'MeetSphere couldn’t start a meeting just now. Trying again usually works.'
              : member
              ? 'Your camera opens first. Nobody sees you until you join.'
              : 'Your camera opens first. Nobody sees you until you join, and no account is needed.'}
        </p>
      </section>

      <form className={styles.join} onSubmit={joinMeeting} noValidate>
        <label htmlFor="meeting-code" className={styles.label}>
          Join with a link or code
        </label>
        <div className={styles.field} data-error={codeError}>
          <input
            id="meeting-code"
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
              setCodeError(false);
            }}
            placeholder="abc-defg-hjk"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={codeError}
            aria-describedby={codeError ? 'meeting-code-error' : undefined}
          />
          <button type="submit" aria-label="Join meeting" className={styles.go}>
            <ArrowRightIcon size={22} />
          </button>
        </div>
        {codeError && (
          <p id="meeting-code-error" className={styles.error}>
            That doesn’t look like a meeting link or code.
          </p>
        )}
      </form>

      {meetings && <Meetings upcoming={meetings.upcoming} earlier={meetings.earlier} boards={meetings.boards} />}

      <FocusSwitch initial={focus} className={styles.focus} />
      <Clock className={styles.clock} />
    </main>
  );
}
