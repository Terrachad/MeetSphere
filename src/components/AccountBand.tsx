'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/auth-client';
import styles from './AccountBand.module.css';

/**
 * Home's top band beside the wordmark, on every page you reach from it: your room, your recordings, your
 * name, which opens your account, and signing out; or, signed out, the way in. A phone has no room for the
 * name, so Account stands in its place and signing out is in the account.
 */
export function AccountBand({ name, here }: { name: string | null; here?: '/recordings' | '/settings' }) {
  const router = useRouter();
  const signOut = async () => {
    await authClient.signOut();
    router.refresh();
  };
  return (
    <nav className={styles.account} aria-label="Account">
      {name !== null ? (
        <>
          <Link href="/room">Your room</Link>
          <Link href="/recordings" aria-current={here === '/recordings' ? 'page' : undefined}>
            Recordings
          </Link>
          <Link href="/settings" className={styles.name} aria-current={here === '/settings' ? 'page' : undefined}>
            {name}
          </Link>
          <Link href="/settings" className={styles.phone} aria-current={here === '/settings' ? 'page' : undefined}>
            Account
          </Link>
          <button type="button" className={styles.signOut} onClick={() => void signOut()}>
            Sign out
          </button>
        </>
      ) : (
        <Link href="/sign-in">Sign in</Link>
      )}
    </nav>
  );
}
