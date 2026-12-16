import {
  canUse,
  isAccessCodeShape,
  normaliseAccessCode,
  proStatus,
  type EntitlementRow,
} from './pro';

const NOW = '2027-01-10T12:00:00Z';
const row = (over: Partial<EntitlementRow>): EntitlementRow => ({
  source: 'comp',
  starts_at: '2027-01-01T00:00:00Z',
  expires_at: null,
  revoked_at: null,
  ...over,
});

describe('proStatus', () => {
  it('is inactive with no rows, revoked, expired or future rows', () => {
    expect(proStatus([], NOW)).toEqual({ active: false, source: null, expiresAt: null });
    expect(
      proStatus(
        [
          row({ revoked_at: '2027-01-05T00:00:00Z' }),
          row({ expires_at: '2027-01-09T00:00:00Z' }),
          row({ starts_at: '2027-02-01T00:00:00Z' }),
          row({ source: 'trial' }),
        ],
        NOW,
      ).active,
    ).toBe(false);
  });

  it('reports open-ended access over dated access', () => {
    expect(
      proStatus(
        [row({ source: 'code', expires_at: '2027-03-01T00:00:00Z' }), row({ source: 'comp' })],
        NOW,
      ),
    ).toEqual({ active: true, source: 'comp', expiresAt: null });
  });

  it('reports the latest end date, and a paid subscription over complimentary access', () => {
    expect(
      proStatus(
        [
          row({ source: 'code', expires_at: '2027-03-01T00:00:00Z' }),
          row({ source: 'store', expires_at: '2027-02-01T00:00:00Z' }),
        ],
        NOW,
      ),
    ).toEqual({ active: true, source: 'store', expiresAt: '2027-03-01T00:00:00Z' });
  });
});

describe('canUse', () => {
  it('allows everything while the paywall is off, else needs Pro', () => {
    const none = proStatus([], NOW);
    const pro = proStatus([row({})], NOW);
    expect(canUse('recipe_import', none)).toBe(true);
    expect(canUse('recipe_import', none, true)).toBe(false);
    expect(canUse('recipe_import', pro, true)).toBe(true);
  });
});

describe('access codes', () => {
  it('normalises and checks the shape', () => {
    expect(normaliseAccessCode(' friends 2027 ')).toBe('FRIENDS2027');
    expect(isAccessCodeShape('FRIENDS-2027')).toBe(true);
    expect(isAccessCodeShape('ABC')).toBe(false);
    expect(isAccessCodeShape('NO_UNDERSCORE')).toBe(false);
  });
});
