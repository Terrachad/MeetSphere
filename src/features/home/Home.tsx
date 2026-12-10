'use client';

import { useState, type FormEvent } from 'react';
import { ArrowRightIcon } from '@/components/icons';
import { NameTag } from '@/components/NameTag';
import { useCall } from '@/features/call/CallProvider';
import { createMeetingCode, parseMeetingCode } from '@/lib/meeting-code';
import { Clock } from './Clock';
import styles from './Home.module.css';

export function Home() {
  const { phase, open } = useCall();
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState(false);

  const startMeeting = () => open({ code: createMeetingCode(), title: ['New', 'meeting'] });

  const joinMeeting = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseMeetingCode(code);
    setCodeError(!parsed);
    if (parsed) void open({ code: parsed, title: ['Meeting', parsed] });
  };

  return (
    <main className={styles.home} data-leaving={phase !== 'idle' && phase !== 'opening'}>
      <section className={styles.lead}>
        <button type="button" className={styles.start} onClick={startMeeting} disabled={phase !== 'idle'} aria-label="Start a meeting">
          <NameTag lines={['Start a', 'meeting']} size="display" as="span" />
        </button>
        <p className={styles.sub} aria-live="polite">
          {phase === 'opening'
            ? 'Allow your camera and microphone to continue.'
            : 'Your camera opens first. Nobody sees you until you join.'}
        </p>
      </section>

      <form className={styles.join} onSubmit={joinMeeting} noValidate>
        <label htmlFor="meeting-code" className={styles.label}>
          Join with a link or code
        </label>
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
      </form>

      <Clock className={styles.clock} />
    </main>
  );
}
