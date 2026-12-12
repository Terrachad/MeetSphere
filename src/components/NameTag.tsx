import type { CSSProperties, ElementType, Ref } from 'react';
import { splitName } from '@/lib/names';
import styles from './NameTag.module.css';

type NameTagProps = {
  /** A person's name, split over two lines. Use `lines` to set the break yourself. */
  name?: string;
  lines?: [string, string];
  size?: 'small' | 'medium' | 'large' | 'display';
  as?: ElementType;
  className?: string;
  /** Receives the bar, whose fill follows a voice level through the --voice custom property. */
  voiceRef?: Ref<HTMLElement>;
  /** Leaves a point-sized gap after the first line, where the live point lands. */
  withLanding?: boolean;
  /** Without its own bar, when the frame around the name carries the voice instead, as a call's tiles do. */
  bar?: boolean;
};

/** A name set like the wordmark: two lines of wide capitals with the bar on the left. */
export function NameTag({
  name = '',
  lines,
  size = 'medium',
  as: Tag = 'p',
  className,
  voiceRef,
  withLanding = false,
  bar = true,
}: NameTagProps) {
  const [first, second] = lines ?? splitName(name);
  // On a phone the largest size shrinks to fit its longest line, rather than run off the screen.
  const longest = Math.max(first.length, second?.length ?? 0);
  return (
    <Tag
      className={[styles.tag, styles[size], className].filter(Boolean).join(' ')}
      style={{ '--longest': longest } as CSSProperties}
    >
      {bar && <i ref={voiceRef} className={styles.bar} aria-hidden="true" />}
      <span className={styles.lines}>
        <span className={styles.line}>
          <span className={styles.text}>{first}</span>
          {withLanding && <em className={styles.landing} data-landing="" aria-hidden="true" />}
        </span>
        {second && (
          <span className={styles.line}>
            <span className={styles.text}>{second}</span>
          </span>
        )}
      </span>
    </Tag>
  );
}
