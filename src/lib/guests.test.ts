import { guestStep, UNNAMED_GUEST } from './guests';

describe('guestStep', () => {
  it('asks someone without an account for a name, and makes their temporary account with it', () => {
    expect(guestStep(null)).toBe('account');
  });

  it('asks someone trying MeetSphere, whose temporary account has no name yet, for their name only', () => {
    expect(guestStep({ name: UNNAMED_GUEST, isGuest: true })).toBe('name');
  });

  it('asks nothing of a guest who gave a name before, or of a member', () => {
    expect(guestStep({ name: 'Олена', isGuest: true })).toBeNull();
    expect(guestStep({ name: 'Ana Ruiz', isGuest: false })).toBeNull();
  });
});
