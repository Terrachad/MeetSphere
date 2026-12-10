import { createMeetingCode, isMeetingCode, parseMeetingCode } from './meeting-code';

describe('createMeetingCode', () => {
  it('makes three dash-separated groups of letters', () => {
    expect(createMeetingCode()).toMatch(/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  });

  it('never uses letters that are easy to misread', () => {
    const codes = Array.from({ length: 200 }, () => createMeetingCode()).join('');
    expect(codes).not.toMatch(/[ilo]/);
  });

  it('is deterministic for a given random source', () => {
    expect(createMeetingCode(() => 0)).toBe('aaa-aaaa-aaa');
  });
});

describe('parseMeetingCode', () => {
  it('accepts a bare code', () => {
    expect(parseMeetingCode('abc-defg-hjk')).toBe('abc-defg-hjk');
  });

  it('accepts a full meeting link', () => {
    expect(parseMeetingCode('https://meetsphere.app/m/abc-defg-hjk?x=1')).toBe('abc-defg-hjk');
  });

  it('accepts a code typed without dashes, in capitals, with spaces around it', () => {
    expect(parseMeetingCode('  ABCDEFGHJK ')).toBe('abc-defg-hjk');
  });

  it('rejects anything else', () => {
    expect(parseMeetingCode('')).toBeNull();
    expect(parseMeetingCode('hello')).toBeNull();
    expect(parseMeetingCode('abc-defg-hjo')).toBeNull();
    expect(isMeetingCode('abc-defg-hjkk')).toBe(false);
  });
});
