'use client';

import { Notice } from '@/components/Notice';
import type { CallStatus } from '@/features/call/useCallRoom';

/** A call that is over for you, and why: said as a page of its own, the camera already off. */
export type Over = { status: Extract<CallStatus, 'refused' | 'locked' | 'replaced' | 'removed' | 'ended' | 'failed'>; recorded: boolean };

const SAID: Record<Over['status'], { title: [string, string]; text: string }> = {
  ended: { title: ['Meeting', 'ended'], text: 'The host ended the meeting.' },
  removed: { title: ['You were', 'removed'], text: 'The host removed you from the call.' },
  refused: { title: ['Not', 'let in'], text: 'The host didn’t let you in.' },
  locked: { title: ['Meeting', 'locked'], text: 'The host has locked this meeting.' },
  replaced: { title: ['Joined', 'elsewhere'], text: 'You joined this meeting from another window, so this one left the call.' },
  failed: { title: ['Couldn’t', 'connect'], text: 'MeetSphere couldn’t reach the call, so nobody saw or heard you. Trying again usually works.' },
};

export function MeetingOver({ over }: { over: Over }) {
  const { title, text } = SAID[over.status];
  return (
    <Notice
      title={title}
      text={over.recorded ? `${text} Your recording was saved.` : text}
      // Anything but an ended meeting can be tried again from its lobby: joined elsewhere by mistake, couldn't
      // connect, or turned away and let back in by the host since.
      action={
        over.status === 'replaced'
          ? { label: 'Join here instead', onClick: () => window.location.reload() }
          : over.status === 'ended'
            ? undefined
            : { label: 'Try again', onClick: () => window.location.reload() }
      }
    />
  );
}
