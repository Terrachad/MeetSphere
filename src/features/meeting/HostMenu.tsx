'use client';

import { useEffect, useRef, useState } from 'react';
import { lowerEveryHand, muteEveryone, setMeetingRules } from '@/server/meeting-actions';
import type { MeetingRules } from './Room';
import styles from './HostMenu.module.css';

type HostMenuProps = { code: string; rules: MeetingRules; onRules: (rules: MeetingRules) => void; handsUp: boolean };

/** The host's controls for the whole meeting: who may come in, and everyone's mics and hands. */
export function HostMenu({ code, rules, onRules, handsUp }: HostMenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeIfOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeIfOutside);
    return () => document.removeEventListener('pointerdown', closeIfOutside);
  }, [open]);

  // The switch moves at once; if the server says no, it moves back.
  const change = (next: Partial<MeetingRules>) => {
    onRules({ ...rules, ...next });
    void setMeetingRules(code, next)
      .then((result) => 'error' in result && onRules(rules))
      .catch(() => onRules(rules));
  };

  return (
    <span
      ref={root}
      className={styles.root}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false);
      }}
    >
      <button type="button" className={styles.toggle} aria-expanded={open} onClick={() => setOpen(!open)}>
        Host
      </button>
      {open && (
        <div className={styles.menu} role="group" aria-label="Host">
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
        </div>
      )}
    </span>
  );
}
