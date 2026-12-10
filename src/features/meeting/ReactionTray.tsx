'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ReactIcon } from '@/components/icons';
import { REACTIONS, type Reaction } from '@/lib/reactions';
import styles from './ReactionTray.module.css';

const NAMES: Record<Reaction, string> = {
  '👍': 'Thumbs up',
  '👏': 'Applause',
  '😂': 'Laughing',
  '❤️': 'Heart',
  '🎉': 'Celebrate',
};

type ReactionTrayProps = {
  onReact: (reaction: Reaction) => void;
  handRaised: boolean;
  onHand: (up: boolean) => void;
};

/**
 * The React button and the small tray above it: a reaction for everyone, or a raised hand. The tray is
 * drawn at the top of the page, because your own camera frame sits above the room and would cover it.
 */
export function ReactionTray({ onReact, handRaised, onHand }: ReactionTrayProps) {
  // Where the tray opens: just above the button, measured as it opens.
  const [anchor, setAnchor] = useState<{ left: number; bottom: number } | null>(null);
  const open = anchor !== null;
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const tray = useRef<HTMLDivElement>(null);

  const setOpen = (next: boolean) => {
    const box = toggle.current?.getBoundingClientRect();
    setAnchor(next && box ? { left: box.left, bottom: window.innerHeight - box.top } : null);
  };

  useEffect(() => {
    if (!open) return;
    const closeIfOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!root.current?.contains(target) && !tray.current?.contains(target)) setAnchor(null);
    };
    const close = () => setAnchor(null);
    document.addEventListener('pointerdown', closeIfOutside);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', closeIfOutside);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const pick = (act: () => void) => {
    act();
    setAnchor(null);
  };

  return (
    // Key events from the tray reach this handler too: React passes them up through the portal.
    <div
      ref={root}
      className={styles.root}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          setAnchor(null);
        }
      }}
    >
      {anchor &&
        createPortal(
          <div
            ref={tray}
            className={styles.tray}
            role="group"
            aria-label="Reactions"
            style={{ '--tray-left': `${anchor.left}px`, '--tray-bottom': `${anchor.bottom}px` } as CSSProperties}
          >
            {REACTIONS.map((reaction) => (
              <button
                key={reaction}
                type="button"
                className={styles.reaction}
                aria-label={NAMES[reaction]}
                onClick={() => pick(() => onReact(reaction))}
              >
                {reaction}
              </button>
            ))}
            <button
              type="button"
              className={styles.hand}
              aria-pressed={handRaised}
              onClick={() => pick(() => onHand(!handRaised))}
            >
              <span aria-hidden="true">✋</span> {handRaised ? 'Lower hand' : 'Raise hand'}
            </button>
          </div>,
          document.body,
        )}
      <button
        ref={toggle}
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        data-hand={handRaised}
        onClick={() => setOpen(!open)}
      >
        <ReactIcon />
        <span className={styles.label}>{handRaised ? 'Hand raised' : 'React'}</span>
      </button>
    </div>
  );
}
