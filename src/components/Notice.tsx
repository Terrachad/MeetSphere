import Link from 'next/link';
import { NameTag } from './NameTag';
import styles from './Notice.module.css';

type NoticeProps = {
  title: [string, string];
  text: string;
  /** Something to do before going back, such as trying again. */
  action?: { label: string; onClick: () => void };
};

/** A page that can't show what was asked for: what happened, set like every other title, and the way back. */
export function Notice({ title, text, action }: NoticeProps) {
  return (
    <main className={styles.notice}>
      <NameTag lines={title} size="display" as="h1" />
      <p className={styles.text}>{text}</p>
      <p className={styles.ways}>
        {action && (
          <button type="button" className={styles.back} onClick={action.onClick}>
            {action.label}
          </button>
        )}
        <Link href="/" className={styles.back}>
          Back to start
        </Link>
      </p>
    </main>
  );
}
