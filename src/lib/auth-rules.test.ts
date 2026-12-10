import { authErrorMessage, safeReturnPath } from './auth-rules';

describe('safeReturnPath', () => {
  it('keeps paths on this site', () => {
    expect(safeReturnPath('/m/abc-defg-hjk')).toBe('/m/abc-defg-hjk');
    expect(safeReturnPath('/room')).toBe('/room');
  });

  it('turns anything that could leave the site into the start page', () => {
    for (const value of ['https://example.com', '//example.com', '/\\example.com', 'room', '', undefined, null]) {
      expect(safeReturnPath(value)).toBe('/');
    }
  });
});

describe('authErrorMessage', () => {
  it('says plainly what went wrong', () => {
    expect(authErrorMessage({ code: 'INVALID_EMAIL_OR_PASSWORD' })).toBe('That email and password don’t match.');
    expect(authErrorMessage({ code: 'PASSWORD_TOO_SHORT' })).toMatch(/at least 8 characters/);
  });

  it('asks people to wait when they hit the limit', () => {
    expect(authErrorMessage({ status: 429 })).toBe('Too many tries from here. Wait a minute, then try again.');
  });

  it('falls back to a calm general message', () => {
    expect(authErrorMessage({ code: 'SOMETHING_NEW' })).toBe('Something went wrong. Try again.');
    expect(authErrorMessage(null)).toBe('Something went wrong. Try again.');
  });
});
