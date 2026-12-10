// @vitest-environment node
import { TokenVerifier } from 'livekit-server-sdk';
import { callsConfigured, createCallPass } from './calls';

const KEY = 'test-key';
const SECRET = 'test-secret-that-is-only-used-in-this-test';

describe('call passes', () => {
  beforeEach(() => {
    vi.stubEnv('LIVEKIT_URL', 'wss://example.livekit.test');
    vi.stubEnv('LIVEKIT_API_KEY', KEY);
    vi.stubEnv('LIVEKIT_API_SECRET', SECRET);
  });
  afterEach(() => vi.unstubAllEnvs());

  it('lets one person into one meeting, to send and receive media and notices, and nothing more', async () => {
    const pass = await createCallPass({ id: 'person-1', name: 'Олена Шевченко' }, 'abc-defg-hjk');
    expect(pass.url).toBe('wss://example.livekit.test');

    const claims = await new TokenVerifier(KEY, SECRET).verify(pass.token);
    expect(claims.sub).toBe('person-1');
    expect(claims.name).toBe('Олена Шевченко');
    expect(claims.video).toMatchObject({ room: 'abc-defg-hjk', roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true });
    expect(claims.video?.roomAdmin).toBeFalsy();
    expect(claims.exp! - claims.nbf!).toBeLessThanOrEqual(3600);
  });

  it('is off until all three LiveKit values are set', () => {
    expect(callsConfigured()).toBe(true);
    vi.stubEnv('LIVEKIT_API_SECRET', '');
    expect(callsConfigured()).toBe(false);
  });
});
