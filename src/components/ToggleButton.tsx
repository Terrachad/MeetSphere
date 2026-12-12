import type { ReactNode } from 'react';
import styles from './ToggleButton.module.css';

type ToggleButtonProps = {
  on: boolean;
  label: string;
  iconOn: ReactNode;
  iconOff: ReactNode;
  onToggle: () => void;
  disabled?: boolean;
  shortcut?: string;
  compact?: boolean;
};

export function ToggleButton({ on, label, iconOn, iconOff, onToggle, disabled, shortcut, compact }: ToggleButtonProps) {
  return (
    <button
      type="button"
      className={[styles.toggle, compact && styles.compact].filter(Boolean).join(' ')}
      aria-pressed={on}
      aria-label={compact ? `${label} ${on ? 'on' : 'off'}` : undefined}
      title={shortcut ? `${label} (${shortcut})` : label}
      disabled={disabled}
      onClick={onToggle}
    >
      {on ? iconOn : iconOff}
      <span className={styles.label}>
        {label} <span className={styles.state}>{on ? 'on' : 'off'}</span>
      </span>
    </button>
  );
}
