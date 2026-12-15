'use client';

import { Notice } from '@/components/Notice';
import type { CallStatus } from '@/features/call/useCallRoom';

/** A call that is over for you, and why: said as a page of its own, the camera already off. */
export type Over = { status: Extract<CallStatus, 'refused' | 'locked' | 'replaced' | 'removed' | 'ended'>; recorded: boolean };

const SAID: Record<Over['status'], { title: [string, string]; text: string }> = {
  ended: { title: ['Meeting', 'ended'], text: 'The host ended the meeting.' },
  removed: { title: ['You were', 'removed'], text: 'The host removed you from the call.' },
  refused: { title: ['Not', 'let in'], text: 'The host didn’t let you in.' },
  locked: { title: ['Meeting', 'locked'], text: 'The host has locked this meeting.' },
  replaced: { title: ['Joined', 'elsewhere'], text: 'You joined this meeting from another window, so this one left the call.' },
};

export function MeetingOver({ over }: { over: Over }) {
  const { title, text } = SAID[over.status];
  return (
    <Notice
      title={title}
      text={over.recorded ? `${text} Your recording was saved.` : text}
      // Joined in another window by mistake: this one can take the call back.
      action={over.status === 'replaced' ? { label: 'Join here instead', onClick: () => window.location.reload() } : undefined}
    />
  );
}
