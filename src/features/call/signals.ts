import { isReaction, type Reaction } from '@/lib/reactions';

/**
 * Small messages people in a call send each other over LiveKit's data channel. Anyone in a call can
 * send data, so everything received is checked before it is believed.
 */

/** What each person tells everyone else about themselves; sent whole on every change. */
export type PersonState = { recording: boolean; hand: boolean };
export const NOTHING_TO_SAY: PersonState = { recording: false, hand: false };

export const STATE_TOPIC = 'state';
export const REACTION_TOPIC = 'reaction';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const encodeSignal = (value: PersonState | { reaction: Reaction }): Uint8Array<ArrayBuffer> =>
  encoder.encode(JSON.stringify(value));

function parse(payload: Uint8Array): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(decoder.decode(payload));
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function readState(payload: Uint8Array): PersonState | null {
  const value = parse(payload);
  if (typeof value?.recording !== 'boolean' || typeof value.hand !== 'boolean') return null;
  return { recording: value.recording, hand: value.hand };
}

export function readReaction(payload: Uint8Array): Reaction | null {
  const value = parse(payload);
  return isReaction(value?.reaction) ? value.reaction : null;
}

export const hasNews = (state: PersonState) => state.recording || state.hand;
