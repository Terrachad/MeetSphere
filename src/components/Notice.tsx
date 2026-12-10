import Link from 'next/link';
import { NameTag } from './NameTag';
import styles from './Notice.module.css';

/** A page that can't show what was asked for: what happened, set like every other title, and the way back. */
export function Notice({ title, text }: { title: [string, string]; text: string }) {
  return (
    <main className={styles.notice}>
      <NameTag lines={title} size="display" as="h1" />
      <p className={styles.text}>{text}</p>
      <Link href="/" className={styles.back}>
        Back to start
      </Link>
    </main>
  );
}
