import { boardEnabled, boardPass, xdocsOrigin } from './board';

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
