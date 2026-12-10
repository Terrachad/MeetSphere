'use client';

import { useState } from 'react';
import { FOCUS_COOKIE } from '@/lib/focus';
import { FocusIcon } from './icons';
import styles from './FocusSwitch.module.css';

const A_YEAR = 60 * 60 * 24 * 365;

/** Black and white, or colour. The page changes at once; the cookie keeps the choice for every page after. */
export function FocusSwitch({ initial, className }: { initial: boolean; className?: string }) {
  const [focus, setFocus] = useState(initial);
  const toggle = () => {
    const next = !focus;
    setFocus(next);
    document.documentElement.dataset.focus = next ? 'on' : 'off';
    document.cookie = `${FOCUS_COOKIE}=${next ? 'on' : 'off'}; path=/; max-age=${A_YEAR}; samesite=lax`;
  };
  return (
    <button
      type="button"
      role="switch"
      aria-checked={focus}
      className={[styles.switch, className].filter(Boolean).join(' ')}
      title={focus ? 'Black and white. Switch off for colour.' : 'Colour. Switch on for black and white.'}
      onClick={toggle}
    >
      <FocusIcon size={18} />
      <span>Focus {focus ? 'on' : 'off'}</span>
    </button>
  );
}
