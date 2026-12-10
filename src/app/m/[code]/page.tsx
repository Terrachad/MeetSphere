import type { Metadata } from 'next';
import Link from 'next/link';
import { MeetingScreen } from '@/features/meeting/MeetingScreen';
import { isMeetingCode } from '@/lib/meeting-code';
import styles from './page.module.css';

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return { title: `${code} · MeetSphere` };
}

export default async function MeetingPage({ params }: Props) {
  const { code } = await params;
  if (!isMeetingCode(code)) {
    return (
      <main className={styles.invalid}>
        <p>This meeting link isn’t valid.</p>
        <Link href="/">Back to start</Link>
      </main>
    );
  }
  return <MeetingScreen code={code} />;
}
