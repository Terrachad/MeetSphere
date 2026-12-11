'use client';

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import styles from './BoardPicker.module.css';

type BoardPickerProps = {
  /** Where it opens: just above the button that opened it. */
  at: { left: number; bottom: number };
  /** xDocs' address; a pasted link must be one of its own. */
  origin: string;
  onOpen: (link: string | null) => void;
  onClose: () => void;
};

/** Whether this is a link to a page or board in this xDocs: a share link, or a surface's own address. */
export function isSurfaceLink(text: string, origin: string): boolean {
  try {
    const url = new URL(text.trim());
    return url.origin === origin && /^\/(join|s)\/[A-Za-z0-9_-]+\/?$/.test(url.pathname);
  } catch {
    return false;
  }
}

/**
 * What to put in the big frame for everyone: the meeting's own board, or any page or board from xDocs,
 * pasted as a link. A share link opens with its own role; a surface's own address only for its owner.
 */
export function BoardPicker({ at, origin, onOpen, onClose }: BoardPickerProps) {
  const [link, setLink] = useState('');
  const [wrong, setWrong] = useState(false);
  const panel = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const closeIfOutside = (event: PointerEvent) => {
      if (!panel.current?.contains(event.target as Node)) onClose();
    };
    // The click that opened the panel is still on its way; listening starts after it.
    const timer = window.setTimeout(() => document.addEventListener('pointerdown', closeIfOutside));
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerdown', closeIfOutside);
    };
  }, [onClose]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!isSurfaceLink(link, origin)) return setWrong(true);
    onOpen(link.trim());
  };

  return createPortal(
    <form
      ref={panel}
      className={styles.picker}
      aria-label="Open a board"
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
      style={{ '--picker-left': `${at.left}px`, '--picker-bottom': `${at.bottom}px` } as CSSProperties}
    >
      <button type="button" className={styles.fresh} onClick={() => onOpen(null)}>
        New board for this meeting
      </button>
      <label className={styles.field} data-wrong={wrong}>
        <span>Or paste a link from xDocs</span>
        <input
          value={link}
          onChange={(event) => {
            setLink(event.target.value);
            setWrong(false);
          }}
          placeholder={`${origin}/join/…`}
          autoComplete="off"
          spellCheck={false}
          autoFocus
        />
      </label>
      {wrong && (
        <p className={styles.wrong} role="alert">
          That isn’t a link to a page or board in xDocs.
        </p>
      )}
      <button type="submit" className={styles.open}>
        Open for everyone
      </button>
      <p className={styles.hint}>A share link opens with the rights it gives. A page or board you own opens for everyone here to edit.</p>
    </form>,
    document.body,
  );
}
