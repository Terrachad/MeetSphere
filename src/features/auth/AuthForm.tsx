'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { NameTag } from '@/components/NameTag';
import { authClient } from '@/lib/auth-client';
import { authErrorMessage, MIN_PASSWORD_LENGTH } from '@/lib/auth-rules';
import { splitName } from '@/lib/names';
import styles from './AuthForm.module.css';

type Mode = 'sign-in' | 'create';

type AuthFormProps = { mode: Mode; returnTo: string; googleEnabled: boolean };

const modeLink = (mode: Mode, returnTo: string) =>
  `/sign-in?${new URLSearchParams({ ...(mode === 'create' ? { mode } : {}), next: returnTo })}`;

export function AuthForm({ mode, returnTo, googleEnabled }: AuthFormProps) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const creating = mode === 'create';
  const firstName = name.trim().split(/\s+/)[0] ?? '';
  // Creating an account sets your name the way the room will show it.
  const heading: [string, string] = creating ? (name.trim() ? splitName(name) : ['Your', 'name']) : ['Sign', 'in'];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: failure } = creating
      ? await authClient.signUp.email({ name: name.trim(), email, password })
      : await authClient.signIn.email({ email, password });
    if (failure) {
      setError(authErrorMessage(failure));
      setBusy(false);
      return;
    }
    router.replace(returnTo);
    router.refresh();
  };

  return (
    <main className={styles.page}>
      <form className={styles.form} onSubmit={submit}>
        <NameTag
          lines={heading}
          size="display"
          as="h1"
          className={creating && !name.trim() ? styles.placeholder : undefined}
        />

        <div className={styles.fields}>
          {creating && (
            <label className={styles.field}>
              <span>Your name, as people in a meeting will see it</span>
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={60} />
            </label>
          )}
          <label className={styles.field}>
            <span>Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </label>
          <label className={styles.field}>
            <span>Password{creating ? `, at least ${MIN_PASSWORD_LENGTH} characters` : ''}</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={creating ? 'new-password' : 'current-password'}
              minLength={MIN_PASSWORD_LENGTH}
              required
            />
          </label>
          <p className={styles.error} role="alert">
            {error}
          </p>
        </div>

        <aside className={styles.aside} aria-label="Your room">
          <p className={styles.asideLabel}>{creating ? 'Comes with your account' : 'Waiting for you'}</p>
          <NameTag
            lines={[firstName ? `${firstName}’s` : 'Your', 'room']}
            size="large"
            as="p"
            className={[styles.roomName, firstName ? undefined : styles.placeholder].filter(Boolean).join(' ')}
          />
          <p className={styles.asideText}>
            {creating
              ? 'A link that never changes. Share it once, and people can come back to it any time.'
              : 'Sign in to open your room, and to see what is coming up.'}
          </p>
        </aside>

        <div className={styles.foot}>
          <p className={styles.other}>
            {creating ? (
              <>
                Have an account? <Link href={modeLink('sign-in', returnTo)}>Sign in</Link>
              </>
            ) : (
              <>
                New here? <Link href={modeLink('create', returnTo)}>Create an account</Link>
              </>
            )}
            {googleEnabled && (
              <button
                type="button"
                className={styles.google}
                onClick={() => void authClient.signIn.social({ provider: 'google', callbackURL: returnTo })}
              >
                Continue with Google
              </button>
            )}
          </p>
          <button type="submit" className={styles.submit} disabled={busy}>
            <span>{creating ? 'Create' : 'Sign in'}</span>
            <kbd>Enter</kbd>
          </button>
        </div>
      </form>
    </main>
  );
}
