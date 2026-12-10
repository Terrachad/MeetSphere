// Letters only, without the ones people misread when a code is spoken or handwritten (i, l, o).
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz';
const GROUPS = [3, 4, 3];
const CODE_PATTERN = new RegExp(`^${GROUPS.map((n) => `[${ALPHABET}]{${n}}`).join('-')}$`);

export function createMeetingCode(random: () => number = Math.random): string {
  return GROUPS.map((length) =>
    Array.from({ length }, () => ALPHABET[Math.floor(random() * ALPHABET.length)]).join(''),
  ).join('-');
}

export function isMeetingCode(value: string): boolean {
  return CODE_PATTERN.test(value);
}

/** Accepts a bare code, a code typed without dashes, or a full meeting link. */
export function parseMeetingCode(input: string): string | null {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return null;

  const fromLink = trimmed.match(/\/m\/([a-z-]+)/)?.[1];
  const candidate = fromLink ?? trimmed;
  if (isMeetingCode(candidate)) return candidate;

  const letters = candidate.replace(/[^a-z]/g, '');
  const total = GROUPS.reduce((sum, n) => sum + n, 0);
  if (letters.length !== total) return null;

  let offset = 0;
  const regrouped = GROUPS.map((n) => {
    const part = letters.slice(offset, offset + n);
    offset += n;
    return part;
  }).join('-');
  return isMeetingCode(regrouped) ? regrouped : null;
}
