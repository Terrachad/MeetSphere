'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ArrowRightIcon } from '@/components/icons';
import { parseMeetingCode } from '@/lib/meeting-code';
import styles from './JoinForm.module.css';

/** A meeting's link or code, pasted or typed, opens its lobby. Anything else is turned away with a reason. */
export function JoinForm({ className, label = 'Join with a link or code' }: { className?: string; label?: string }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState(false);

  const joinMeeting = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseMeetingCode(code);
    setCodeError(!parsed);
    if (parsed) router.push(`/m/${parsed}`);
  };

  return (
    <form className={className} onSubmit={joinMeeting} noValidate>
      <label htmlFor="meeting-code" className={styles.label}>
        {label}
      </label>
      <div className={styles.box}>
        <div className={styles.field} data-error={codeError}>
          <input
            id="meeting-code"
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
              setCodeError(false);
            }}
            placeholder="abc-defg-hjk"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={codeError}
            aria-describedby={codeError ? 'meeting-code-error' : undefined}
          />
          <button type="submit" aria-label="Join meeting" className={styles.go}>
            <ArrowRightIcon size={22} />
          </button>
        </div>
        {codeError && (
          <p id="meeting-code-error" className={styles.error}>
            That doesn’t look like a meeting link or code.
          </p>
        )}
      </div>
    </form>
  );
}
