/** The name a temporary account is made with, before its person says what to call them (Better Auth's default). */
export const UNNAMED_GUEST = 'Anonymous';

/**
 * What the lobby asks of someone before they join: an account made with their name (no account yet), only their
 * name (a temporary account made by starting a meeting to try), or nothing (they have a name already).
 */
export type GuestStep = 'account' | 'name' | null;

export function guestStep(viewer: { name: string; isGuest: boolean } | null): GuestStep {
  if (!viewer) return 'account';
  return viewer.isGuest && viewer.name === UNNAMED_GUEST ? 'name' : null;
}
