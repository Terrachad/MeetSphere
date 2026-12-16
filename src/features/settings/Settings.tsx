'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { AccountBand } from '@/components/AccountBand';
import { NameTag } from '@/components/NameTag';
import { authClient } from '@/lib/auth-client';
import { authErrorMessage, MIN_PASSWORD_LENGTH } from '@/lib/auth-rules';
import form from '@/features/auth/AuthForm.module.css';
import styles from './Settings.module.css';

type Status = { error: boolean; text: string } | null;

const CONFIRM_FOR_MS = 3000;

/** One part of your account, set like Home's list: its name over a hairline, what it does, and its action. */
function Part({ title, lede, children }: { title: string; lede: string; children: ReactNode }) {
  return (
    <section className={styles.part} aria-label={title}>
      <h2 className={styles.head}>{title}</h2>
      <p className={styles.lede}>{lede}</p>
      {children}
    </section>
  );
}

/** A part's form: its fields, one action, and a line saying how it went. */
function Act({
  action,
  also,
  onSubmit,
  children,
}: {
  action: string;
  also?: ReactNode;
  onSubmit: () => Promise<Status>;
  children?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setStatus(null);
    setStatus(await onSubmit());
    setBusy(false);
  };
  return (
    <form onSubmit={submit}>
      {children && <div className={styles.fields}>{children}</div>}
      <div className={styles.foot}>
        <button type="submit" className={styles.action} disabled={busy}>
          {action}
        </button>
        {also}
        <p className={styles.status} data-error={status?.error || undefined} role="status">
          {status?.text}
        </p>
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className={form.field}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Settings({ name, email, hasPassword }: { name: string; email: string; hasPassword: boolean }) {
  const router = useRouter();
  const [newName, setNewName] = useState(name);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  // Deleting takes a second press within a few seconds, as ending a meeting for everyone does.
  const [deleting, setDeleting] = useState(false);
  useEffect(() => {
    if (!deleting) return;
    const timer = window.setTimeout(() => setDeleting(false), CONFIRM_FOR_MS);
    return () => window.clearTimeout(timer);
  }, [deleting]);

  const signOut = async () => {
    await authClient.signOut();
    router.replace('/');
    router.refresh();
  };

  return (
    <>
      <AccountBand name={name} here="/settings" />
      <main className={styles.page}>
        <div className={styles.layout}>
          <div className={styles.lead}>
            <NameTag lines={['Your', 'account']} size="display" as="h1" />
            <p className={styles.sub}>
              Signed in as {email}. See <Link href="/privacy">what we keep</Link>, and for how long.
            </p>
          </div>

          <div className={styles.parts}>
            <Part title="Name" lede="How people see you in a call: on your tile, in the people list and on a board.">
              <Act
                action="Save name"
                onSubmit={async () => {
                  const trimmed = newName.trim();
                  if (!trimmed) return { error: true, text: 'A name can’t be empty.' };
                  const { error } = await authClient.updateUser({
                    name: trimmed,
                  });
                  if (error) return { error: true, text: authErrorMessage(error) };
                  router.refresh();
                  return { error: false, text: 'Saved.' };
                }}
              >
                <Field label="Name">
                  <input value={newName} onChange={(e) => setNewName(e.target.value)} autoComplete="name" maxLength={60} required />
                </Field>
              </Act>
            </Part>

            {hasPassword && (
              <Part title="Password" lede="Changing it signs you out everywhere else.">
                <Act
                  action="Change password"
                  onSubmit={async () => {
                    const { error } = await authClient.changePassword({
                      currentPassword: current,
                      newPassword: next,
                      revokeOtherSessions: true,
                    });
                    if (error) {
                      return {
                        error: true,
                        text: error.code === 'INVALID_PASSWORD' ? 'The current password isn’t right.' : authErrorMessage(error),
                      };
                    }
                    setCurrent('');
                    setNext('');
                    return {
                      error: false,
                      text: 'Changed. You’re signed out everywhere else.',
                    };
                  }}
                >
                  <Field label="Current password">
                    <input
                      type="password"
                      value={current}
                      onChange={(e) => setCurrent(e.target.value)}
                      autoComplete="current-password"
                      required
                    />
                  </Field>
                  <Field label={`New password, at least ${MIN_PASSWORD_LENGTH} characters`}>
                    <input
                      type="password"
                      value={next}
                      onChange={(e) => setNext(e.target.value)}
                      autoComplete="new-password"
                      minLength={MIN_PASSWORD_LENGTH}
                      required
                    />
                  </Field>
                </Act>
              </Part>
            )}

            <Part title="Signed in" lede="Signed in on a computer or a phone you no longer use? Sign out there from here.">
              <Act
                action="Sign out everywhere else"
                also={
                  <button type="button" className={styles.action} onClick={() => void signOut()}>
                    Sign out here
                  </button>
                }
                onSubmit={async () => {
                  const { error } = await authClient.revokeOtherSessions();
                  return error
                    ? { error: true, text: authErrorMessage(error) }
                    : {
                        error: false,
                        text: 'Done. Only this browser is signed in.',
                      };
                }}
              />
            </Part>

            <Part
              title="Delete the account"
              lede="Your meetings and recordings go with it; meetings others host stay theirs. This can’t be undone."
            >
              <Act
                action={deleting ? 'Click again to delete it' : 'Delete account'}
                onSubmit={async () => {
                  if (!deleting) {
                    setDeleting(true);
                    return null;
                  }
                  const { error } = await authClient.deleteUser(hasPassword ? { password: confirm } : {});
                  if (error) {
                    setDeleting(false);
                    if (error.code === 'INVALID_PASSWORD')
                      return {
                        error: true,
                        text: 'That password isn’t right.',
                      };
                    if (error.code === 'SESSION_EXPIRED')
                      return {
                        error: true,
                        text: 'Sign in again, then delete it.',
                      };
                    return { error: true, text: authErrorMessage(error) };
                  }
                  router.replace('/');
                  router.refresh();
                  return null;
                }}
              >
                {hasPassword && (
                  <Field label="Your password, to confirm">
                    <input
                      type="password"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      autoComplete="current-password"
                      required
                    />
                  </Field>
                )}
              </Act>
            </Part>
          </div>
        </div>
      </main>
    </>
  );
}
