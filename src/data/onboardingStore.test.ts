import { onboardingToProfileUpdate } from '@/domain/account';

import { INITIAL_ONBOARDING, selectOnboardingAnswers, useOnboardingStore } from './onboardingStore';

const get = () => useOnboardingStore.getState();

describe('onboarding store', () => {
  beforeEach(() => get().reset());

  it('starts empty with 3 training days', () => {
    expect(selectOnboardingAnswers(get())).toEqual(INITIAL_ONBOARDING);
    expect(get().trainingDays).toBe(3);
  });

  it('holds every answer', () => {
    get().setCycleTracking(true);
    get().setCountry('nz');
    get().toggleDietFlag('vegan');
    get().toggleDietFlag('halal');
    get().toggleDietFlag('vegan');
    get().setGoal('gain');
    get().setActivityLevel('very_active');
    get().setBody({ heightCm: '180', birthYear: '1990' });
    get().setTrainingDays(5);

    expect(selectOnboardingAnswers(get())).toEqual({
      cycleTracking: true,
      country: 'NZ',
      dietFlags: ['halal'],
      goal: 'gain',
      activityLevel: 'very_active',
      heightCm: '180',
      weightKg: '',
      birthYear: '1990',
      trainingDays: 5,
    });
  });

  it('clears diet flags for "None"', () => {
    get().toggleDietFlag('vegan');
    get().clearDietFlags();
    expect(get().dietFlags).toEqual([]);
  });

  it('resets', () => {
    get().setCountry('AU');
    get().reset();
    expect(selectOnboardingAnswers(get())).toEqual(INITIAL_ONBOARDING);
  });

  it('feeds the profile update', () => {
    get().setCycleTracking(false);
    get().setCountry('AU');
    const update = onboardingToProfileUpdate(selectOnboardingAnswers(get()), {
      nowIso: '2026-12-16T00:00:00.000Z',
      currentYear: 2026,
    });
    expect(update).toMatchObject({
      cycle_tracking: false,
      country: 'AU',
      training_days_per_week: 3,
      onboarded_at: '2026-12-16T00:00:00.000Z',
    });
  });
});
