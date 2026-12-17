import { boardEnabled, boardPass, endBoardsOf, meetingGoneNote, xdocsOrigin } from './board';

const SECRET = 'a-secret-only-for-these-checks-0123456789';

/** Reads a pass the way xDocs does (src/lib/call-pass.ts there): HMAC SHA-256 over the base64url body. */
async function readAsXdocs(pass: string, secret: string) {
  const [body, signature] = pass.split('.');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const valid = await crypto.subtle.verify('HMAC', key, Buffer.from(signature!, 'base64url'), new TextEncoder().encode(body));
  return valid ? JSON.parse(Buffer.from(body!, 'base64url').toString('utf8')) : null;
}

describe('the board pass', () => {
  beforeEach(() => {
    vi.stubEnv('CALL_BOARD_SECRET', SECRET);
    vi.stubEnv('XDOCS_URL', 'https://xdocs.example.test/anything');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('is signed the way xDocs checks it, names in any script included, and ends within minutes', async () => {
    const pass = await boardPass({ m: 'abc-defg-hjk', t: 'Design review', u: 'user-1', n: 'Олена Шевченко', o: true });
    const read = await readAsXdocs(pass, SECRET);
    expect(read).toMatchObject({ m: 'abc-defg-hjk', t: 'Design review', u: 'user-1', n: 'Олена Шевченко', o: true });
    expect(read.e * 1000).toBeGreaterThan(Date.now());
    expect(read.e * 1000).toBeLessThanOrEqual(Date.now() + 5 * 60_000 + 1000);
    expect(await readAsXdocs(pass, 'some-other-secret-0123456789abcdef')).toBeNull();
  });

  it('is offered only when xDocs and the secret are both set', () => {
    expect(xdocsOrigin()).toBe('https://xdocs.example.test');
    expect(boardEnabled()).toBe(true);
    vi.stubEnv('XDOCS_URL', '');
    expect(boardEnabled()).toBe(false);
  });
});

describe('telling xDocs a meeting is gone', () => {
  beforeEach(() => {
    vi.stubEnv('CALL_BOARD_SECRET', SECRET);
    vi.stubEnv('XDOCS_URL', 'https://xdocs.example.test/anything');
  });
  afterEach(() => vi.unstubAllEnvs());

  type Sent = { url: string; type: string | null; note: string };
  /** Stands in for xDocs: answers each note in turn with the given status, or loses it on the way (null). */
  function xdocsAnswering(...answers: (number | null)[]) {
    const sent: Sent[] = [];
    const send = (async (url: string, init: RequestInit) => {
      sent.push({ url, type: new Headers(init.headers).get('content-type'), note: JSON.parse(String(init.body)).note });
      const status = answers.length > 1 ? answers.shift()! : answers[0]!;
      if (status === null) throw new TypeError('fetch failed');
      return new Response(null, { status });
    }) as unknown as typeof fetch;
    return { sent, send };
  }

  it('is a note signed like a pass that only says which meeting, and ends within two minutes', async () => {
    const read = await readAsXdocs(await meetingGoneNote('abc-defg-hjk'), SECRET);
    expect(Object.keys(read).sort()).toEqual(['e', 'k', 'm']);
    expect(read).toMatchObject({ k: 'meeting-deleted', m: 'abc-defg-hjk' });
    expect(read.e * 1000).toBeGreaterThan(Date.now() + 60_000);
    expect(read.e * 1000).toBeLessThanOrEqual(Date.now() + 120_000);
  });

  it('sends one note for each meeting, to xDocs alone, as JSON', async () => {
    const xdocs = xdocsAnswering(200);
    await endBoardsOf(['abc-defg-hjk', 'mno-pqrs-tuv'], xdocs.send);
    expect(xdocs.sent.map(({ url, type }) => ({ url, type }))).toEqual([
      { url: 'https://xdocs.example.test/api/call-board/meeting-deleted', type: 'application/json' },
      { url: 'https://xdocs.example.test/api/call-board/meeting-deleted', type: 'application/json' },
    ]);
    const meetings = await Promise.all(xdocs.sent.map(async ({ note }) => (await readAsXdocs(note, SECRET)).m));
    expect(meetings.sort()).toEqual(['abc-defg-hjk', 'mno-pqrs-tuv']);
  });

  it('sends it again when it is lost or xDocs fails, three times at most, and never when xDocs refuses it', async () => {
    const lostThenTaken = xdocsAnswering(null, 503, 200);
    await endBoardsOf(['abc-defg-hjk'], lostThenTaken.send);
    expect(lostThenTaken.sent).toHaveLength(3);

    const alwaysLost = xdocsAnswering(null);
    await endBoardsOf(['abc-defg-hjk'], alwaysLost.send);
    expect(alwaysLost.sent).toHaveLength(3);

    const refused = xdocsAnswering(403);
    await endBoardsOf(['abc-defg-hjk'], refused.send);
    expect(refused.sent).toHaveLength(1);
  });

  it('sends nothing without xDocs or the secret', async () => {
    const xdocs = xdocsAnswering(200);
    vi.stubEnv('CALL_BOARD_SECRET', '');
    await endBoardsOf(['abc-defg-hjk'], xdocs.send);
    expect(xdocs.sent).toHaveLength(0);
  });
});
