import 'server-only';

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

/** m: the meeting's code, t: its title, u: the person's id in the call, n: their name, o: they are opening it. */
export type BoardPassClaims = { m: string; t: string; u: string; n: string; o: boolean };

const text = new TextEncoder();
const toBase64url = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url');

/**
 * A short pass to the meeting's board in xDocs, signed with the secret the two apps share. xDocs checks it,
 * signs a guest in under the call name when needed, and opens the board for editing.
 */
export async function boardPass(claims: BoardPassClaims): Promise<string> {
  const body = toBase64url(text.encode(JSON.stringify({ ...claims, e: Math.floor(Date.now() / 1000) + PASS_SECONDS })));
  const key = await crypto.subtle.importKey('raw', text.encode(process.env.CALL_BOARD_SECRET!), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, text.encode(body)));
  return `${body}.${toBase64url(signature)}`;
}
