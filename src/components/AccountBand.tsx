'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/auth-client';
import styles from './AccountBand.module.css';

/**
 * Home's top band beside the wordmark, on every page you reach from it: your room, your recordings, your
 * name and signing out; or, signed out, the way in.
 */
export function AccountBand({ name, here }: { name: string | null; here?: '/recordings' }) {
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
          <span className={styles.name}>{name}</span>
          <button type="button" onClick={() => void signOut()}>
            Sign out
          </button>
        </>
      ) : (
        <Link href="/sign-in">Sign in</Link>
      )}
    </nav>
  );
}
