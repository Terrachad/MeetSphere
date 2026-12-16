'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styles from './Popover.module.css';

type PopoverProps = {
  label: ReactNode;
  ariaLabel?: string;
  className?: string;
  /** For a panel that needs more room than a list of lines. */
  panelClassName?: string;
  /** Names the panel, when it is a group of choices of its own, like adding a meeting to a calendar. */
  panelLabel?: string;
  children: ReactNode;
};

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * A button and the panel it opens, drawn at the top of the page so nothing in the room covers it. It opens
 * under a button high on the screen and over one low on it; on a phone it is a sheet from the bottom edge.
 * Opening it moves the keyboard into it; Esc closes it and hands the keyboard back to its button, and tabbing
 * out of it or pressing anywhere else closes it.
 */
export function Popover({ label, ariaLabel, className, panelClassName, panelLabel, children }: PopoverProps) {
  const [anchor, setAnchor] = useState<CSSProperties | null>(null);
  const root = useRef<HTMLSpanElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const open = anchor !== null;

  // A button low on the screen, like the call's More, opens its panel upwards; it scrolls if it is taller
  // than the room it has.
  const place = () => {
    const box = toggle.current?.getBoundingClientRect();
    if (!box) return null;
    const right = `${window.innerWidth - box.right}px`;
    const up = box.top > window.innerHeight / 2;
    const at: Record<string, string> = up
      ? { '--menu-bottom': `${window.innerHeight - box.top + 10}px`, '--menu-room': `${box.top - 22}px` }
      : { '--menu-top': `${box.bottom + 10}px`, '--menu-room': `${window.innerHeight - box.bottom - 22}px` };
    return { ...at, '--menu-right': right } as CSSProperties;
  };
  const close = (returnFocus: boolean) => {
    setAnchor(null);
    if (returnFocus) toggle.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    const closeIfOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!root.current?.contains(target) && !panel.current?.contains(target)) setAnchor(null);
    };
    // A phone's address bar showing or hiding changes the height; only a new width moves the button.
    let width = window.innerWidth;
    const follow = () => {
      if (window.innerWidth === width) return setAnchor(place());
      width = window.innerWidth;
      setAnchor(null);
    };
    document.addEventListener('pointerdown', closeIfOutside);
    window.addEventListener('resize', follow);
    return () => {
      document.removeEventListener('pointerdown', closeIfOutside);
      window.removeEventListener('resize', follow);
    };
  }, [open]);

  return (
    <span
      ref={root}
      className={styles.root}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          close(true);
        }
      }}
    >
      <button
        ref={toggle}
        type="button"
        className={className}
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => (open ? close(false) : setAnchor(place()))}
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
            role={panelLabel ? 'group' : undefined}
            aria-label={panelLabel}
            onClick={(event) => (event.target as Element).closest('[data-dismiss]') && setAnchor(null)}
            onBlur={(event) => {
              const next = event.relatedTarget as Node | null;
              if (next && !panel.current?.contains(next) && !root.current?.contains(next)) setAnchor(null);
            }}
          >
            {children}
          </div>,
          document.body,
        )}
    </span>
  );
}
