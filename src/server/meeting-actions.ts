'use server';

import { scheduleProblem, type ScheduleInput, type ScheduleProblem } from '@/lib/schedule-rules';
import { callsConfigured, createCallPass, type CallPass } from './calls';
import { getDb } from './db';
import { createMeeting, findMeeting } from './meetings';
import { getViewer } from './session';

export async function startInstantMeeting(): Promise<{ code: string } | { error: 'signed-out' }> {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) return { error: 'signed-out' };
  const code = await createMeeting(await getDb(), { hostId: viewer.id, title: 'New meeting', kind: 'instant' });
  return { code };
}

export async function scheduleMeeting(
  input: ScheduleInput,
): Promise<{ code: string } | { error: 'signed-out' | ScheduleProblem }> {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) return { error: 'signed-out' };
  const problem = scheduleProblem(input, new Date());
  if (problem) return { error: problem };
  const code = await createMeeting(await getDb(), {
    hostId: viewer.id,
    title: input.title.trim(),
    kind: 'scheduled',
    startsAt: new Date(input.startsAt),
  });
  return { code };
}

export type CallPassResult = CallPass | { error: 'calls-off' | 'signed-out' | 'not-found' };

/** Asked for at the moment someone joins, never while a page renders. */
export async function getCallPass(code: string): Promise<CallPassResult> {
  if (!callsConfigured()) return { error: 'calls-off' };
  const viewer = await getViewer();
  if (!viewer) return { error: 'signed-out' };
  if (!(await findMeeting(await getDb(), code))) return { error: 'not-found' };
  return createCallPass(viewer, code);
}
