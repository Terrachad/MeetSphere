import 'server-only';
import { after } from 'next/server';

/** xDocs' address, where a call's board lives; the board shows only when this and the shared secret are set. */
export function xdocsOrigin(): string | null {
  try {
    return process.env.XDOCS_URL ? new URL(process.env.XDOCS_URL).origin : null;
  } catch {
    return null;
  }
}

export const boardEnabled = () => Boolean(process.env.CALL_BOARD_SECRET && xdocsOrigin());

/** How long a pass lasts: long enough to open the board, short enough that a copied one soon goes stale. */
const PASS_SECONDS = 5 * 60;
/** How long the note that a meeting is gone stays good: long enough to arrive, too short to keep. */
const NOTE_SECONDS = 90;

/** m: the meeting's code, t: its title, u: the person's id in the call, n: their name, o: they are opening it. */
export type BoardPassClaims = { m: string; t: string; u: string; n: string; o: boolean };

const text = new TextEncoder();
const toBase64url = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url');

/** Signed with the secret the two apps share, the way xDocs reads both a pass and a note. */
async function signed(claims: Record<string, unknown>): Promise<string> {
  const body = toBase64url(text.encode(JSON.stringify(claims)));
  const key = await crypto.subtle.importKey('raw', text.encode(process.env.CALL_BOARD_SECRET!), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, text.encode(body)));
  return `${body}.${toBase64url(signature)}`;
}

const secondsFrom = (now: number, seconds: number) => Math.floor(now / 1000) + seconds;

/**
 * A short pass to the meeting's board in xDocs. xDocs checks it, signs a guest in under the call name when
 * needed, and opens the board for editing.
 */
export async function boardPass(claims: BoardPassClaims): Promise<string> {
  return signed({ ...claims, e: secondsFrom(Date.now(), PASS_SECONDS) });
}

/** Tells xDocs a meeting is gone; it never opens a board, and xDocs never takes a pass for it. */
export async function meetingGoneNote(code: string, now = Date.now()): Promise<string> {
  return signed({ k: 'meeting-deleted', m: code, e: secondsFrom(now, NOTE_SECONDS) });
}

/** How many notes go to xDocs at once, so deleting an account with many meetings doesn't flood it. */
const NOTES_AT_ONCE = 5;
const TRIES = 3;
const NOTE_TIMEOUT_MS = 5_000;

async function tellGone(origin: string, code: string, send: typeof fetch): Promise<void> {
  for (let tried = 1; ; tried++) {
    try {
      const response = await send(`${origin}/api/call-board/meeting-deleted`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ note: await meetingGoneNote(code) }),
        signal: AbortSignal.timeout(NOTE_TIMEOUT_MS),
      });
      // Sent again, it is harmless; refused, sending it again would change nothing.
      if (response.status < 500) return;
    } catch {
      // Lost on the way: safe to send again.
    }
    if (tried === TRIES) return;
    await new Promise((resolve) => setTimeout(resolve, 500 * tried));
  }
}

/**
 * Meetings gone from MeetSphere: xDocs ends the access their calls gave anyone to its boards, and the meeting's
 * link there leads nowhere. Whoever made a board, and anyone it was shared with, keeps it.
 */
export async function endBoardsOf(codes: string[], send: typeof fetch = fetch): Promise<void> {
  const origin = xdocsOrigin();
  if (!origin || !process.env.CALL_BOARD_SECRET) return;
  for (let start = 0; start < codes.length; start += NOTES_AT_ONCE) {
    await Promise.all(codes.slice(start, start + NOTES_AT_ONCE).map((code) => tellGone(origin, code, send)));
  }
}

/** As endBoardsOf, once the answer to whoever deleted them has gone, so they don't wait on xDocs. */
export function endBoardsLater(codes: string[]): void {
  if (!boardEnabled() || codes.length === 0) return;
  try {
    after(() => endBoardsOf(codes));
  } catch {
    // Outside a request there is no "after": send now.
    void endBoardsOf(codes).catch(() => undefined);
  }
}
