'use server';

import { scheduleProblem, type ScheduleInput, type ScheduleProblem } from '@/lib/schedule-rules';
import { callsConfigured, createCallPass, type CallPass } from './calls';
import { getDb } from './db';
import { createMeeting, findMeeting } from './meetings';
import { withinLimit } from './rate-limit';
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

const PASSES_PER_MINUTE = 20;

export type CallPassResult = CallPass | { error: 'calls-off' | 'signed-out' | 'not-found' | 'too-many' };

/** Asked for at the moment someone joins, never while a page renders. */
export async function getCallPass(code: string): Promise<CallPassResult> {
  if (!callsConfigured()) return { error: 'calls-off' };
  const viewer = await getViewer();
  if (!viewer) return { error: 'signed-out' };
  const db = await getDb();
  if (!(await withinLimit(db, `call-pass:${viewer.id}`, PASSES_PER_MINUTE, 60_000))) return { error: 'too-many' };
  if (!(await findMeeting(db, code))) return { error: 'not-found' };
  return createCallPass(viewer, code);
}
