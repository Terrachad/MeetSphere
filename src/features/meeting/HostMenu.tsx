'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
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

type PopoverProps = {
  label: ReactNode;
  ariaLabel?: string;
  className?: string;
  /** For a panel that needs more room than a list of lines. */
  panelClassName?: string;
  children: ReactNode;
};

/**
 * A button and the panel it opens, drawn at the top of the page so your own camera frame never covers it.
 * It opens under a button high on the screen and over one low on it; on a phone, above the call's controls.
 */
export function Popover({ label, ariaLabel, className, panelClassName, children }: PopoverProps) {
  const [anchor, setAnchor] = useState<CSSProperties | null>(null);
  const root = useRef<HTMLSpanElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const open = anchor !== null;

  // A button low on the screen, like the call's More, opens its panel upwards; it scrolls if it is taller
  // than the room it has.
  const setOpen = (next: boolean) => {
    const box = toggle.current?.getBoundingClientRect();
    if (!next || !box) return setAnchor(null);
    const right = `${window.innerWidth - box.right}px`;
    const up = box.top > window.innerHeight / 2;
    const place: Record<string, string> = up
      ? { '--menu-bottom': `${window.innerHeight - box.top + 10}px`, '--menu-room': `${box.top - 22}px` }
      : { '--menu-top': `${box.bottom + 10}px`, '--menu-room': `${window.innerHeight - box.bottom - 22}px` };
    setAnchor({ ...place, '--menu-right': right } as CSSProperties);
  };

  useEffect(() => {
    if (!open) return;
    const closeIfOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!root.current?.contains(target) && !panel.current?.contains(target)) setAnchor(null);
    };
    const close = () => setAnchor(null);
    document.addEventListener('pointerdown', closeIfOutside);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', closeIfOutside);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  return (
    <span
      ref={root}
      className={styles.root}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false);
      }}
    >
      <button
        ref={toggle}
        type="button"
        className={className}
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen(!open)}
      >
        {label}
      </button>
      {anchor &&
        createPortal(
          // A line that opens something of its own, like Board's picker, closes the panel it was chosen from.
          <div
            ref={panel}
            className={[styles.menu, panelClassName].filter(Boolean).join(' ')}
            style={anchor}
            onClick={(event) => (event.target as Element).closest('[data-dismiss]') && setAnchor(null)}
          >
            {children}
          </div>,
          document.body,
        )}
    </span>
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
