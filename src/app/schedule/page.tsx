import type { Metadata } from 'next';
import { Notice } from '@/components/Notice';
import { ScheduleForm } from '@/features/schedule/ScheduleForm';
import { getDb } from '@/server/db';
import { scheduledMeetingOf } from '@/server/meetings';
import { requireMember } from '@/server/session';

export const metadata: Metadata = { title: 'Schedule · MeetSphere' };

type Props = { searchParams: Promise<{ code?: string | string[] }> };

/** A new meeting, or, with `code`, one you scheduled, to change or cancel. */
export default async function SchedulePage({ searchParams }: Props) {
  const { code } = await searchParams;
  const viewer = await requireMember(typeof code === 'string' ? `/schedule?${new URLSearchParams({ code })}` : '/schedule');
  if (typeof code !== 'string') return <ScheduleForm name={viewer.name} />;
  const meeting = await scheduledMeetingOf(await getDb(), code, viewer.id);
  if (!meeting) return <Notice title={['No such', 'meeting']} text="There’s no meeting of yours to change at this link." />;
  return <ScheduleForm name={viewer.name} editing={{ code: meeting.code, title: meeting.title, startsAt: meeting.startsAt.toISOString() }} />;
}
