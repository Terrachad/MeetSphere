import { isReaction, type Reaction } from '@/lib/reactions';

/**
 * Small messages people in a call send each other over LiveKit's data channel. Anyone in a call can
 * send data, so everything received is checked before it is believed.
 */

/** What each person tells everyone else about themselves; sent whole on every change. */
/** board: they opened a board in the call, which everyone sees until they close it or leave. */
export type PersonState = { recording: boolean; hand: boolean; board: boolean };
export const NOTHING_TO_SAY: PersonState = { recording: false, hand: false, board: false };

export const STATE_TOPIC = 'state';
export const REACTION_TOPIC = 'reaction';
export const CHAT_TOPIC = 'chat';
/** Notices the server sends for the host; they arrive with no sender. */
export const HOST_TOPIC = 'host';

export type HostNotice = { lowerHands: true } | { knock: true };

/** The longest chat message, in characters. */
export const CHAT_MAX = 1000;

/** One chat message as it travels; who sent it comes from the call, never from the message. */
export type ChatLine = { id: string; text: string };

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const encodeSignal = (
  value: PersonState | { reaction: Reaction } | { chat: ChatLine } | HostNotice,
): Uint8Array<ArrayBuffer> =>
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
  return { recording: value.recording, hand: value.hand, board: value.board === true };
}

export function readReaction(payload: Uint8Array): Reaction | null {
  const value = parse(payload);
  return isReaction(value?.reaction) ? value.reaction : null;
}

export function readChat(payload: Uint8Array): ChatLine | null {
  const chat = parse(payload)?.chat;
  if (typeof chat !== 'object' || chat === null) return null;
  const { id, text } = chat as Record<string, unknown>;
  if (typeof id !== 'string' || id.length === 0 || id.length > 64 || typeof text !== 'string') return null;
  const trimmed = text.trim();
  return trimmed && trimmed.length <= CHAT_MAX ? { id, text: trimmed } : null;
}

export function readHostNotice(payload: Uint8Array): HostNotice | null {
  const value = parse(payload);
  if (value?.lowerHands === true) return { lowerHands: true };
  if (value?.knock === true) return { knock: true };
  return null;
}

export const hasNews = (state: PersonState) => state.recording || state.hand || state.board;
