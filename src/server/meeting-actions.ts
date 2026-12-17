'use server';

import { scheduleProblem, type ScheduleInput, type ScheduleProblem } from '@/lib/schedule-rules';
import {
  callIsEmpty,
  callsConfigured,
  createCallPass,
  endCall,
  muteEveryoneBut,
  muteMicrophone,
  removeFromCall,
  sendHostNotice,
  type CallPass,
} from './calls';
import { admissionOf, admit, answer, letBackIn, setRules, startAfresh, turnAway, turnedAwayFrom, waitingFor, type Admission, type Knock } from './admission';
import { boardEnabled, boardPass, endBoardsLater } from './board';
import { getDb } from './db';
import {
  cancelScheduled,
  changeScheduled,
  createMeeting,
  findMeeting,
  forgetVisit,
  noteBoardOpen,
  noteJoin,
  readBoardOpen,
  restoreVisit,
  type MeetingRecord,
} from './meetings';
import { withinLimit } from './rate-limit';
import { getViewer, type Viewer } from './session';

const STARTS_PER_HOUR = 30;

/** Anyone can start one: someone trying MeetSphere hosts it from a temporary account, no account asked. */
export async function startInstantMeeting(): Promise<{ code: string } | { error: 'signed-out' | 'too-many' }> {
  const viewer = await getViewer();
  if (!viewer) return { error: 'signed-out' };
  const db = await getDb();
  if (!(await withinLimit(db, `start:${viewer.id}`, STARTS_PER_HOUR, 60 * 60_000))) return { error: 'too-many' };
  const code = await createMeeting(db, { hostId: viewer.id, title: 'New meeting', kind: 'instant' });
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

/** A scheduled meeting of yours, with a new title or time; the same checks as scheduling it. */
export async function changeMeeting(code: string, input: ScheduleInput): Promise<{ code: string } | { error: 'signed-out' | 'not-found' | ScheduleProblem }> {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) return { error: 'signed-out' };
  const problem = scheduleProblem(input, new Date());
  if (problem) return { error: problem };
  const changed = await changeScheduled(await getDb(), code, viewer.id, { title: input.title.trim(), startsAt: new Date(input.startsAt) });
  return changed ? { code } : { error: 'not-found' };
}

/** Gone for everyone, a call already running in it included: it ends as if its host ended it. */
export async function cancelMeeting(code: string): Promise<{ ok: boolean }> {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) return { ok: false };
  const cancelled = await cancelScheduled(await getDb(), code, viewer.id);
  if (cancelled && callsConfigured()) await endCall(code).catch(() => undefined);
  if (cancelled) endBoardsLater([code]);
  return { ok: cancelled };
}

/**
 * What Undo needs to put a meeting back on your list as it was: its times, when a board that stays yours last
 * opened in it, and until when one opened for the call only still opens.
 */
export type ForgottenVisit = { first: string; last: string; board: string | null; until: string | null };

/** Off your list of earlier meetings, for you alone; the meeting itself stays. Returns what Undo needs. */
export async function forgetMeeting(code: string): Promise<ForgottenVisit | null> {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) return null;
  const visit = await forgetVisit(await getDb(), code, viewer.id);
  return visit
    ? {
        first: visit.firstJoinedAt.toISOString(),
        last: visit.lastJoinedAt.toISOString(),
        board: visit.boardOpenedAt?.toISOString() ?? null,
        until: visit.boardUntil?.toISOString() ?? null,
      }
    : null;
}

export async function rememberMeeting(code: string, visit: ForgottenVisit): Promise<{ ok: boolean }> {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) return { ok: false };
  const first = new Date(visit.first);
  const last = new Date(visit.last);
  const board = visit.board === null ? null : new Date(visit.board);
  // A page from before boards could open for the call only sends no `until`.
  const until = visit.until == null ? null : new Date(visit.until);
  if ([first, last, board, until].some((at) => at !== null && Number.isNaN(at.getTime()))) return { ok: false };
  return {
    ok: await restoreVisit(await getDb(), code, viewer.id, { firstJoinedAt: first, lastJoinedAt: last, boardOpenedAt: board, boardUntil: until }),
  };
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
const BOARD_PASSES_PER_MINUTE = 20;

/**
 * A pass to this meeting's board in xDocs, for someone the call has let in: the same rule as the call
 * itself, so a locked meeting, a refusal or a removal keeps them off the board too.
 */
export async function getBoardPass(
  code: string,
  opening: boolean,
): Promise<{ pass: string; identity: string } | { error: 'off' | 'signed-out' | 'not-found' | 'not-in' | 'too-many' }> {
  if (!boardEnabled()) return { error: 'off' };
  const viewer = await getViewer();
  if (!viewer) return { error: 'signed-out' };
  const db = await getDb();
  if (!(await withinLimit(db, `board:${viewer.id}`, BOARD_PASSES_PER_MINUTE, 60_000))) return { error: 'too-many' };
  const meeting = await findMeeting(db, code);
  if (!meeting) return { error: 'not-found' };
  if ((await admissionOf(db, meeting, viewer.id)) !== 'in') return { error: 'not-in' };
  const pass = await boardPass({ m: code, t: meeting.title, u: viewer.id, n: viewer.name, o: opening });
  return { pass, identity: viewer.id };
}

/**
 * The board from xDocs is open for you in this meeting's call, so Home can take you back to it later: for good,
 * or until the time xDocs gave when it opened it for the call only. Only ever marks your own place on your own
 * list, and only for a meeting you joined.
 */
export async function noteBoardOpened(code: string, until: string | null = null): Promise<void> {
  if (!boardEnabled()) return;
  const viewer = await getViewer();
  if (!viewer) return;
  const now = new Date();
  const open = readBoardOpen(typeof until === 'string' ? until : null, now);
  if (!open) return;
  const db = await getDb();
  if (!(await withinLimit(db, `board-open:${viewer.id}`, BOARD_PASSES_PER_MINUTE, 60_000))) return;
  const meeting = await findMeeting(db, code);
  if (meeting) await noteBoardOpen(db, meeting.id, viewer.id, now, open);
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
  const meeting = viewer ? await findMeeting(await getDb(), code) : null;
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

/** For the host: everyone removed or refused in this call. */
export async function turnedAway(code: string): Promise<Knock[]> {
  const hosted = await hostedMeeting(code);
  return hosted ? turnedAwayFrom(await getDb(), hosted.meeting.id) : [];
}

/** For the host: undoes a removal or a refusal; the person can join again. */
export async function letBack(code: string, userId: string): Promise<HostResult> {
  const hosted = await hostedMeeting(code);
  if (!hosted) return { error: 'not-host' };
  await letBackIn(await getDb(), hosted.meeting.id, userId);
  return { ok: true };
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
