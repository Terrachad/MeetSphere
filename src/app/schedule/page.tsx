import type { Metadata } from 'next';
import { ScheduleForm } from '@/features/schedule/ScheduleForm';
import { requireMember } from '@/server/session';

export const metadata: Metadata = { title: 'Schedule · MeetSphere' };

export default async function SchedulePage() {
  const viewer = await requireMember('/schedule');
  return <ScheduleForm name={viewer.name} />;
}
