/** The reactions anyone in a call can send. Short on purpose: each one should read at a glance. */
export const REACTIONS = ['👍', '👏', '😂', '❤️', '🎉'] as const;
export type Reaction = (typeof REACTIONS)[number];

export const isReaction = (value: unknown): value is Reaction =>
  typeof value === 'string' && (REACTIONS as readonly string[]).includes(value);

/** How long a reaction stays on screen, and how many can show at once before the oldest go. */
export const REACTION_SHOWN_MS = 1800;
export const MAX_REACTIONS_SHOWN = 16;
