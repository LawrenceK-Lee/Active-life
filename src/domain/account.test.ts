import {
  checkBirthYear,
  checkHeightCm,
  checkUsername,
  checkWeightKg,
  deleteConfirmationMatches,
  DEFAULT_TRAINING_DAYS,
  onboardingStepAllowed,
  onboardingToProfileUpdate,
  profileGoalsForm,
  profileGoalsPatch,
  resolveGate,
  usernameSchema,
  type OnboardingAnswers,
} from './account';
import { COUNTRIES, PINNED_COUNTRIES, countryName, searchCountries } from './countries';

describe('usernameSchema', () => {
  it('trims and lowercases', () => {
    expect(usernameSchema.parse('  Sage.Lifter ')).toBe('sage.lifter');
  });

  it.each(['abc', 'a_b.c', 'user_123', 'x'.repeat(20)])('accepts %s', (name) => {
    expect(usernameSchema.safeParse(name).success).toBe(true);
  });

  it.each([
    ['ab', 'At least 3 characters'],
    ['x'.repeat(21), 'At most 20 characters'],
    ['has space', 'Only letters, numbers, _ and .'],
    ['dash-name', 'Only letters, numbers, _ and .'],
    ['émile', 'Only letters, numbers, _ and .'],
  ])('rejects %s with a friendly message', (name, message) => {
    expect(checkUsername(name)).toEqual({ ok: false, message });
  });

  it('checkUsername returns the normalised value', () => {
    expect(checkUsername(' ABC ')).toEqual({ ok: true, value: 'abc' });
  });
});

describe('resolveGate', () => {
  const session = { user: { id: 'u1' } };
  const done = { username: 'sage', onboarded_at: '2026-12-16T00:00:00Z' };

  it('is loading while the session loads', () => {
    expect(
      resolveGate({ sessionLoading: true, session: null, profileLoading: false, profile: null }),
    ).toBe('loading');
  });

  it('is auth without a session', () => {
    expect(
      resolveGate({ sessionLoading: false, session: null, profileLoading: false, profile: done }),
    ).toBe('auth');
  });

  it('is loading while the profile loads', () => {
    expect(
      resolveGate({ sessionLoading: false, session, profileLoading: true, profile: undefined }),
    ).toBe('loading');
  });

  it('is username when the username is null', () => {
    expect(
      resolveGate({
        sessionLoading: false,
        session,
        profileLoading: false,
        profile: { username: null, onboarded_at: null },
      }),
    ).toBe('username');
  });

  it('is username when the profile row is missing', () => {
    expect(
      resolveGate({ sessionLoading: false, session, profileLoading: false, profile: null }),
    ).toBe('username');
  });

  it('is onboarding when onboarded_at is null', () => {
    expect(
      resolveGate({
        sessionLoading: false,
        session,
        profileLoading: false,
        profile: { username: 'sage', onboarded_at: null },
      }),
    ).toBe('onboarding');
  });

  it('is app when username and onboarded_at are set', () => {
    expect(
      resolveGate({ sessionLoading: false, session, profileLoading: false, profile: done }),
    ).toBe('app');
  });
});

describe('body metric checks', () => {
  it('treats blank as null', () => {
    expect(checkHeightCm('  ')).toEqual({ ok: true, value: null });
  });

  it('accepts values in range, with a decimal comma', () => {
    expect(checkHeightCm('172.5')).toEqual({ ok: true, value: 172.5 });
    expect(checkWeightKg('64,2')).toEqual({ ok: true, value: 64.2 });
    expect(checkBirthYear('1990', 2026)).toEqual({ ok: true, value: 1990 });
  });

  it('rejects out-of-range and non-numeric values', () => {
    expect(checkHeightCm('20')).toEqual({ ok: false, message: 'Enter 100–250 cm' });
    expect(checkWeightKg('abc')).toEqual({ ok: false, message: 'Enter a number' });
    expect(checkBirthYear('2020', 2026)).toEqual({ ok: false, message: 'Enter 1900–2013' });
    expect(checkBirthYear('1990.5', 2026)).toEqual({ ok: false, message: 'Enter a whole number' });
  });
});

describe('onboardingToProfileUpdate', () => {
  const answers: OnboardingAnswers = {
    cycleTracking: true,
    country: 'AU',
    dietFlags: ['vegan'],
    goal: 'maintain',
    activityLevel: 'moderate',
    heightCm: '170',
    weightKg: '',
    birthYear: '1995',
    trainingDays: 4,
  };
  const ctx = { nowIso: '2026-12-16T10:00:00.000Z', currentYear: 2026 };

  it('maps every field and stamps onboarded_at', () => {
    expect(onboardingToProfileUpdate(answers, ctx)).toEqual({
      cycle_tracking: true,
      country: 'AU',
      diet_flags: ['vegan'],
      goal: 'maintain',
      activity_level: 'moderate',
      height_cm: 170,
      weight_kg: null,
      birth_year: 1995,
      training_days_per_week: 4,
      onboarded_at: '2026-12-16T10:00:00.000Z',
    });
  });

  it('defaults an unanswered cycle question to off', () => {
    expect(onboardingToProfileUpdate({ ...answers, cycleTracking: null }, ctx).cycle_tracking).toBe(
      false,
    );
  });

  it('throws on an invalid number', () => {
    expect(() => onboardingToProfileUpdate({ ...answers, heightCm: '999' }, ctx)).toThrow(
      'Enter 100–250 cm',
    );
  });
});

describe('onboardingStepAllowed', () => {
  const empty: OnboardingAnswers = {
    cycleTracking: null,
    country: null,
    dietFlags: [],
    goal: null,
    activityLevel: null,
    heightCm: '',
    weightKg: '',
    birthYear: '',
    trainingDays: 3,
  };

  it('always allows step 1', () => {
    expect(onboardingStepAllowed(1, empty)).toBe(true);
  });

  it('blocks later steps when earlier answers are missing (e.g. after a reload)', () => {
    for (const step of [2, 3, 4, 5]) expect(onboardingStepAllowed(step, empty)).toBe(false);
  });

  it('allows country once cycle tracking is answered, the rest once a country is set', () => {
    const cycle = { ...empty, cycleTracking: false };
    expect(onboardingStepAllowed(2, cycle)).toBe(true);
    expect(onboardingStepAllowed(3, cycle)).toBe(false);
    const country = { ...cycle, country: 'AU' };
    for (const step of [3, 4, 5]) expect(onboardingStepAllowed(step, country)).toBe(true);
  });
});

describe('countries', () => {
  it('has unique ISO-2 codes', () => {
    const codes = COUNTRIES.map((c) => c.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) expect(code).toMatch(/^[A-Z]{2}$/);
  });

  it('pins AU, NZ, GB, US, CA in order', () => {
    expect(PINNED_COUNTRIES.map((c) => c.code)).toEqual(['AU', 'NZ', 'GB', 'US', 'CA']);
  });

  it('searches by name (accent-insensitive) and by code', () => {
    expect(searchCountries('zeal').map((c) => c.code)).toEqual(['NZ']);
    expect(searchCountries('cote').map((c) => c.code)).toContain('CI');
    expect(searchCountries('gb').map((c) => c.code)).toEqual(['GB']);
    expect(countryName('au')).toBe('Australia');
  });
});

describe('profile & goals form', () => {
  const row = {
    sex: 'female',
    birth_year: 1994,
    height_cm: 168,
    weight_kg: 62.5,
    goal: 'maintain',
    activity_level: 'moderate',
    diet_flags: ['vegetarian', 'unknown'],
    country: 'AU',
    training_days_per_week: 4,
  };

  it('maps a profile row to form values, dropping unknown values', () => {
    expect(profileGoalsForm(row)).toEqual({
      sex: 'female',
      birthYear: '1994',
      heightCm: '168',
      weightKg: '62.5',
      goal: 'maintain',
      activityLevel: 'moderate',
      dietFlags: ['vegetarian'],
      country: 'AU',
      trainingDays: 4,
    });
    const blank = profileGoalsForm({
      ...row,
      sex: 'other',
      birth_year: null,
      height_cm: null,
      weight_kg: null,
      goal: 'x',
      activity_level: null,
      diet_flags: null,
      training_days_per_week: null,
    });
    expect(blank.sex).toBeNull();
    expect(blank.goal).toBeNull();
    expect(blank.heightCm).toBe('');
    expect(blank.dietFlags).toEqual([]);
    expect(blank.trainingDays).toBe(DEFAULT_TRAINING_DAYS);
  });

  it('round-trips to a profile update', () => {
    const check = profileGoalsPatch(profileGoalsForm(row), 2026);
    expect(check).toEqual({
      ok: true,
      patch: {
        sex: 'female',
        birth_year: 1994,
        height_cm: 168,
        weight_kg: 62.5,
        goal: 'maintain',
        activity_level: 'moderate',
        diet_flags: ['vegetarian'],
        country: 'AU',
        training_days_per_week: 4,
      },
    });
  });

  it('clears empty numbers and reports out-of-range ones per field', () => {
    const f = { ...profileGoalsForm(row), heightCm: '', weightKg: '500', birthYear: '2020' };
    const check = profileGoalsPatch(f, 2026);
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(Object.keys(check.errors).sort()).toEqual(['birthYear', 'weightKg']);
    }
    const ok = profileGoalsPatch({ ...f, weightKg: '', birthYear: '' }, 2026);
    expect(ok.ok && ok.patch.height_cm).toBeNull();
  });
});

describe('deleteConfirmationMatches', () => {
  it('matches the username ignoring case, spaces and a leading @', () => {
    expect(deleteConfirmationMatches('sage.lifter', 'sage.lifter')).toBe(true);
    expect(deleteConfirmationMatches('  Sage.Lifter ', 'sage.lifter')).toBe(true);
    expect(deleteConfirmationMatches('@SAGE.LIFTER', 'sage.lifter')).toBe(true);
  });

  it('rejects anything else', () => {
    expect(deleteConfirmationMatches('', 'sage.lifter')).toBe(false);
    expect(deleteConfirmationMatches('sage', 'sage.lifter')).toBe(false);
    expect(deleteConfirmationMatches('sage.lifter2', 'sage.lifter')).toBe(false);
    expect(deleteConfirmationMatches('sage.lifter', null)).toBe(false);
    expect(deleteConfirmationMatches('', '')).toBe(false);
  });
});
