'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { currentRules, lowerEveryHand, muteEveryone, setMeetingRules } from '@/server/meeting-actions';
import type { MeetingRules } from './Room';
import styles from './HostMenu.module.css';

type HostMenuProps = { code: string; rules: MeetingRules; onRules: (rules: MeetingRules) => void; handsUp: boolean };

/**
 * The host's controls for the whole meeting: who may come in, and everyone's mics and hands. The menu is
 * drawn at the top of the page, like the reaction tray, so your own camera frame never covers it.
 */
export function HostMenu({ code, rules, onRules, handsUp }: HostMenuProps) {
  // Where the menu opens: under the button, measured as it opens.
  const [anchor, setAnchor] = useState<{ top: number; right: number } | null>(null);
  const open = anchor !== null;
  const root = useRef<HTMLSpanElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const setOpen = (next: boolean) => {
    const box = toggle.current?.getBoundingClientRect();
    setAnchor(next && box ? { top: box.bottom + 10, right: window.innerWidth - box.right } : null);
    // A fresh call may have reset the rules since this page loaded, so the menu shows them as they are now.
    if (next) void currentRules(code).then((now) => now && onRules(now)).catch(() => undefined);
  };

  useEffect(() => {
    if (!open) return;
    const closeIfOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!root.current?.contains(target) && !menu.current?.contains(target)) setAnchor(null);
    };
    const close = () => setAnchor(null);
    document.addEventListener('pointerdown', closeIfOutside);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', closeIfOutside);
      window.removeEventListener('resize', close);
    };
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
      <button ref={toggle} type="button" className={styles.toggle} aria-expanded={open} onClick={() => setOpen(!open)}>
        Host
      </button>
      {anchor &&
        createPortal(
          <div
            ref={menu}
            className={styles.menu}
            role="group"
            aria-label="Host"
            style={{ '--menu-top': `${anchor.top}px`, '--menu-right': `${anchor.right}px` } as CSSProperties}
          >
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
          </div>,
          document.body,
        )}
    </span>
  );
}
