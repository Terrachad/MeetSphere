import type { Metadata } from 'next';
import { RecordingsList } from '@/features/recordings/RecordingsList';
import { getDb } from '@/server/db';
import { listRecordings, storageUsed } from '@/server/recordings';
import { requireMember } from '@/server/session';

export const metadata: Metadata = { title: 'Recordings · MeetSphere' };

export default async function RecordingsPage() {
  const viewer = await requireMember('/recordings');
  const db = await getDb();
  const [rows, used] = await Promise.all([listRecordings(db, viewer.id), storageUsed(db)]);
  return (
    <RecordingsList
      name={viewer.name}
      used={used}
      recordings={rows.map((row) => ({
        id: row.id,
        meetingCode: row.meetingCode,
        bytes: row.bytes,
        durationMs: row.durationMs,
        createdAt: row.createdAt.toISOString(),
      }))}
    />
  );
}
