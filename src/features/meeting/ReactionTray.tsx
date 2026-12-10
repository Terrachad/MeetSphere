'use client';

import { useEffect, useRef, useState } from 'react';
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

/** The React button and the small tray above it: a reaction for everyone, or a raised hand. */
export function ReactionTray({ onReact, handRaised, onHand }: ReactionTrayProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeIfOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeIfOutside);
    return () => document.removeEventListener('pointerdown', closeIfOutside);
  }, [open]);

  const pick = (act: () => void) => {
    act();
    setOpen(false);
  };

  return (
    <div
      ref={root}
      className={styles.root}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          setOpen(false);
        }
      }}
    >
      {open && (
        <div className={styles.tray} role="group" aria-label="Reactions">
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
        </div>
      )}
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        data-hand={handRaised}
        onClick={() => setOpen((was) => !was)}
      >
        <ReactIcon />
        <span className={styles.label}>{handRaised ? 'Hand raised' : 'React'}</span>
      </button>
    </div>
  );
}
