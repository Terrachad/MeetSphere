'use server';

import { scheduleProblem, type ScheduleInput, type ScheduleProblem } from '@/lib/schedule-rules';
import {
  callIsEmpty,
  callsConfigured,
  peopleInCall,
  createCallPass,
  endCall,
  muteEveryoneBut,
  muteMicrophone,
  removeFromCall,
  sendHostNotice,
  type CallPass,
} from './calls';
import { admissionOf, admit, answer, setRules, startAfresh, turnAway, waitingFor, type Admission, type Knock } from './admission';
import { getDb } from './db';
import { createMeeting, findMeeting, noteJoin, personalRoomCode, type MeetingRecord } from './meetings';
import { withinLimit } from './rate-limit';
import { getViewer, type Viewer } from './session';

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

export type CallPassResult =
  | CallPass
  | { error: 'calls-off' | 'signed-out' | 'not-found' | 'too-many' | Exclude<Admission, 'in'> };

/** Asked for at the moment someone joins, never while a page renders. */
export async function getCallPass(code: string): Promise<CallPassResult> {
  const viewer = await getViewer();
  if (!viewer) return { error: 'signed-out' };
  const db = await getDb();
  if (!(await withinLimit(db, `call-pass:${viewer.id}`, PASSES_PER_MINUTE, 60_000))) return { error: 'too-many' };
  const meeting = await findMeeting(db, code);
  if (!meeting) return { error: 'not-found' };
  // Asking to join is what makes it a meeting you were in, whether or not calls are set up here.
  const now = new Date();
  // Being let in is what makes it a meeting you were in, whether or not calls are set up here.
  const noteVisit = () => (viewer.isGuest ? undefined : noteJoin(db, meeting.id, viewer.id, now));
  if (!callsConfigured()) {
    await noteVisit();
    return { error: 'calls-off' };
  }
  // The host arriving to an empty call starts it afresh, so yesterday's lock or refusal doesn't linger.
  if (viewer.id === meeting.hostId && (await callIsEmpty(code))) await startAfresh(db, meeting.id);
  const { admission, knocked } = await admit(db, meeting, viewer.id, now);
  // The host hears a knock at once, rather than finding out on their own next look.
  if (knocked) await sendHostNotice(code, { knock: true }, [meeting.hostId]).catch(() => undefined);
  if (admission !== 'in') return { error: admission };
  await noteVisit();
  return createCallPass(viewer, code);
}

const LOOKS_PER_MINUTE = 40;

/** How many people are in your own room right now, for Home; asked again every little while. */
export async function peopleInYourRoom(): Promise<number | null> {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) return null;
  const db = await getDb();
  if (!(await withinLimit(db, `presence:${viewer.id}`, LOOKS_PER_MINUTE, 60_000))) return null;
  return peopleInCall(await personalRoomCode(db, viewer));
}

/** Where you stand while waiting to be let in. Asked every few seconds, so it only reads. */
export async function admissionStatus(code: string): Promise<Admission | 'too-many'> {
  const viewer = await getViewer();
  if (!viewer) return 'refused';
  const db = await getDb();
  if (!(await withinLimit(db, `admission:${viewer.id}`, LOOKS_PER_MINUTE, 60_000))) return 'too-many';
  const meeting = await findMeeting(db, code);
  return meeting ? admissionOf(db, meeting, viewer.id) : 'refused';
}

type HostResult = { ok: true } | { error: 'not-host' | 'calls-off' };

/** The meeting, when the person asking hosts it. Every host control checks this on the server. */
async function hostedMeeting(code: string): Promise<{ host: Viewer; meeting: MeetingRecord } | null> {
  const viewer = await getViewer();
  const meeting = viewer && !viewer.isGuest ? await findMeeting(await getDb(), code) : null;
  return viewer && meeting?.hostId === viewer.id ? { host: viewer, meeting } : null;
}

async function asHost(code: string, act: (host: Viewer, meeting: MeetingRecord) => Promise<void>): Promise<HostResult> {
  if (!callsConfigured()) return { error: 'calls-off' };
  const hosted = await hostedMeeting(code);
  if (!hosted) return { error: 'not-host' };
  await act(hosted.host, hosted.meeting);
  return { ok: true };
}

/** Who is waiting to be let in, for the host. */
export async function waitingToJoin(code: string): Promise<Knock[]> {
  const hosted = await hostedMeeting(code);
  return hosted ? waitingFor(await getDb(), hosted.meeting.id) : [];
}

export async function letIn(code: string, userId: string, yes: boolean): Promise<HostResult> {
  return asHost(code, async (_host, meeting) => answer(await getDb(), meeting.id, userId, yes));
}

export async function setMeetingRules(code: string, rules: { askToJoin?: boolean; locked?: boolean }): Promise<HostResult> {
  const change = {
    ...(typeof rules.askToJoin === 'boolean' && { askToJoin: rules.askToJoin }),
    ...(typeof rules.locked === 'boolean' && { locked: rules.locked }),
  };
  return asHost(code, async (_host, meeting) => setRules(await getDb(), meeting.id, change));
}

export async function muteParticipant(code: string, identity: string): Promise<HostResult> {
  return asHost(code, () => muteMicrophone(code, identity));
}

export async function removeParticipant(code: string, identity: string): Promise<HostResult> {
  return asHost(code, async (_host, meeting) => {
    await turnAway(await getDb(), meeting.id, identity, new Date());
    await removeFromCall(code, identity);
  });
}

/** The meeting's rules as they are now, for the host's menu. */
export async function currentRules(code: string): Promise<{ askToJoin: boolean; locked: boolean } | null> {
  const hosted = await hostedMeeting(code);
  return hosted ? { askToJoin: hosted.meeting.askToJoin, locked: hosted.meeting.locked } : null;
}

export async function muteEveryone(code: string): Promise<HostResult> {
  return asHost(code, (host) => muteEveryoneBut(code, host.id));
}

export async function lowerEveryHand(code: string): Promise<HostResult> {
  return asHost(code, () => sendHostNotice(code, { lowerHands: true }));
}

export async function endMeetingForEveryone(code: string): Promise<HostResult> {
  return asHost(code, () => endCall(code));
}
