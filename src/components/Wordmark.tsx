'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCall } from '@/features/call/CallProvider';
import { WORDMARK } from './wordmark-geometry';
import styles from './Wordmark.module.css';

export function Wordmark() {
  const { wordmarkRef } = useCall();
  return (
    <Link href="/" className={styles.mark} aria-label="MeetSphere home">
      <Image
        ref={wordmarkRef}
        src="/brand/wordmark.png"
        alt="MeetSphere"
        width={WORDMARK.width}
        height={WORDMARK.height}
        priority
        className={styles.image}
      />
    </Link>
  );
}
