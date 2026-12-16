import { normaliseInviteCode, normaliseUsername, partnerErrorMessage } from './partner';

describe('partnerErrorMessage', () => {
  it('maps self-invite and accepting your own invite', () => {
    const err = { code: '22023', message: 'You cannot invite yourself' };
    expect(partnerErrorMessage(err, 'invite')).toBe("You can't invite yourself.");
    expect(partnerErrorMessage(err, 'accept-code')).toBe("That's your own invite.");
    expect(partnerErrorMessage(err, 'accept')).toBe("That's your own invite.");
  });

  it('maps an unknown username', () => {
    expect(
      partnerErrorMessage({ code: 'P0002', message: 'No user with that username' }, 'invite'),
    ).toBe('No one has that username.');
  });

  it('maps an invalid or expired code, and a gone invite', () => {
    const err = { code: 'P0002', message: 'Invite code is invalid or has expired' };
    expect(partnerErrorMessage(err, 'accept-code')).toBe('That code is invalid or has expired.');
    expect(partnerErrorMessage(err, 'accept')).toBe('That invite is no longer available.');
    expect(partnerErrorMessage(err, 'decline')).toBe('That invite is no longer available.');
  });

  it('maps already linked on either side (incl. the trigger race)', () => {
    expect(
      partnerErrorMessage(
        { code: '55000', message: 'You already have a partner or a pending invite' },
        'create-code',
      ),
    ).toBe('You already have a partner or a pending invite.');
    expect(
      partnerErrorMessage(
        { code: '55000', message: 'That user already has a partner or a pending invite' },
        'accept-code',
      ),
    ).toBe('That user already has a partner or a pending invite.');
    expect(
      partnerErrorMessage({ code: '23505', message: 'User already has a pending…' }, 'accept'),
    ).toBe('You already have a partner or a pending invite.');
  });

  it('maps auth and unknown errors', () => {
    expect(partnerErrorMessage({ code: '42501', message: 'Not authenticated' }, 'unlink')).toBe(
      'Please sign in again.',
    );
    expect(partnerErrorMessage({ code: 'XX000', message: 'boom' }, 'invite')).toBe(
      'Something went wrong. Please try again.',
    );
    expect(partnerErrorMessage({ message: 'network' }, 'invite')).toBe(
      'Something went wrong. Please try again.',
    );
  });
});

describe('normalisers', () => {
  it('strips @ and lowercases usernames', () => {
    expect(normaliseUsername('  @Sam.Cooks ')).toBe('sam.cooks');
  });
  it('uppercases codes and drops spaces', () => {
    expect(normaliseInviteCode(' abcd 2345 ')).toBe('ABCD2345');
  });
});
