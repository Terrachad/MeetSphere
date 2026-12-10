'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FocusSwitch } from '@/components/FocusSwitch';
import { JoinForm } from '@/components/JoinForm';
import { NameTag } from '@/components/NameTag';
import { useCall } from '@/features/call/CallProvider';
import { authClient } from '@/lib/auth-client';
import { startInstantMeeting } from '@/server/meeting-actions';
import type { Viewer } from '@/server/session';
import { Clock } from './Clock';
import { Meetings, type MeetingItem } from './Meetings';
import { YourRoom } from './YourRoom';
import styles from './Home.module.css';

async function newMeetingCode(): Promise<string> {
  const result = await startInstantMeeting();
  if ('error' in result) throw new Error(result.error);
  return result.code;
}

type HomeProps = {
  viewer: Viewer | null;
  meetings: { upcoming: MeetingItem[]; earlier: MeetingItem[] } | null;
  /** Your own room's code, for members. */
  room: string | null;
  /** Black and white when on, colour when off. */
  focus: boolean;
};

export function Home({ viewer, meetings, room, focus }: HomeProps) {
  const router = useRouter();
  const member = viewer && !viewer.isGuest ? viewer : null;
  const { phase, open } = useCall();

  const startMeeting = () => {
    if (!member) return router.push('/sign-in?next=/');
    // The meeting is created while the camera prompt is up, so the server never holds up the opening.
    void open({ title: ['New', 'meeting'], code: newMeetingCode() });
  };

  const signOut = async () => {
    await authClient.signOut();
    router.refresh();
  };

  return (
    <main className={styles.home} data-leaving={phase !== 'idle' && phase !== 'opening'}>
      <nav className={styles.account} aria-label="Account">
        {member ? (
          <>
            <Link href="/room">Your room</Link>
            <Link href="/recordings">Recordings</Link>
            <span className={styles.name}>{member.name}</span>
            <button type="button" onClick={() => void signOut()}>
              Sign out
            </button>
          </>
        ) : (
          <Link href="/sign-in">Sign in</Link>
        )}
      </nav>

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
            : 'Your camera opens first. Nobody sees you until you join.'}
        </p>
      </section>

      <JoinForm className={styles.join} />

      <section className={styles.side}>
        <YourRoom code={room} />
        {meetings && <Meetings upcoming={meetings.upcoming} earlier={meetings.earlier} />}
      </section>

      <FocusSwitch initial={focus} className={styles.focus} />
      <Clock className={styles.clock} />
    </main>
  );
}
