'use client';

import { useEffect, useRef, useState } from 'react';
import { Popover } from '@/components/Popover';
import { currentRules, endMeetingForEveryone, lowerEveryHand, muteEveryone, setMeetingRules } from '@/server/meeting-actions';
import type { MeetingRules } from './Room';
import styles from './HostMenu.module.css';

const CONFIRM_FOR_MS = 3000;

type HostControlsProps = {
  code: string;
  rules: MeetingRules;
  onRules: (rules: MeetingRules) => void;
  handsUp: boolean;
  /** Set when there is someone else to end the meeting for; runs once it has ended, to leave too. */
  onEnded?: () => Promise<void>;
};

/** Ending a meeting for everyone takes a second click, so it can't happen by accident. */
function EndForEveryone({ code, onEnded }: { code: string; onEnded: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = window.setTimeout(() => setAsking(false), CONFIRM_FOR_MS);
    return () => window.clearTimeout(timer);
  }, [asking]);
  return (
    <button
      type="button"
      className={styles.end}
      onClick={() =>
        asking
          ? void endMeetingForEveryone(code)
              .then((result) => ('ok' in result ? onEnded() : undefined))
              .catch(() => undefined)
          : setAsking(true)
      }
    >
      {asking ? 'Click again to end it for everyone' : 'End meeting for everyone'}
    </button>
  );
}

/** The host's controls for the whole meeting: who may come in, everyone's mics and hands, and the end. */
export function HostControls({ code, rules, onRules, handsUp, onEnded }: HostControlsProps) {
  // Set once a switch is pressed here, so the rules read on opening never undo a press that came first.
  const pressed = useRef(false);
  // The switch moves at once; if the server says no, it moves back.
  const change = (next: Partial<MeetingRules>) => {
    pressed.current = true;
    onRules({ ...rules, ...next });
    void setMeetingRules(code, next)
      .then((result) => 'error' in result && onRules(rules))
      .catch(() => onRules(rules));
  };

  // A fresh call may have reset the rules since this page loaded, so they are read again when shown.
  useEffect(() => {
    void currentRules(code)
      .then((now) => now && !pressed.current && onRules(now))
      .catch(() => undefined);
  }, [code, onRules]);

  return (
    <div className={styles.controls} role="group" aria-label="Host">
      <button type="button" role="switch" aria-checked={rules.askToJoin} onClick={() => change({ askToJoin: !rules.askToJoin })}>
        Ask to join <span>{rules.askToJoin ? 'On' : 'Off'}</span>
      </button>
      <button type="button" role="switch" aria-checked={rules.locked} onClick={() => change({ locked: !rules.locked })}>
        Lock meeting <span>{rules.locked ? 'On' : 'Off'}</span>
      </button>
      <hr />
      <button type="button" onClick={() => void muteEveryone(code).catch(() => undefined)}>
        Mute everyone
      </button>
      {handsUp && (
        <button type="button" onClick={() => void lowerEveryHand(code).catch(() => undefined)}>
          Lower all hands
        </button>
      )}
      {onEnded && <EndForEveryone code={code} onEnded={onEnded} />}
    </div>
  );
}

/** The Host menu in the room's header, on a computer. */
export function HostMenu({ className, ...props }: HostControlsProps & { className?: string }) {
  return (
    <Popover label="Host" className={className}>
      <HostControls {...props} />
    </Popover>
  );
}
