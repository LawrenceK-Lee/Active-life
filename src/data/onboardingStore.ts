import { create } from 'zustand';

import {
  DEFAULT_TRAINING_DAYS,
  onboardingStepAllowed,
  type ActivityLevel,
  type DietFlag,
  type Goal,
  type OnboardingAnswers,
} from '@/domain/account';

export interface OnboardingState extends OnboardingAnswers {
  setCycleTracking: (value: boolean) => void;
  setCountry: (code: string) => void;
  toggleDietFlag: (flag: DietFlag) => void;
  clearDietFlags: () => void;
  setGoal: (goal: Goal) => void;
  setActivityLevel: (level: ActivityLevel) => void;
  setBody: (patch: Partial<Pick<OnboardingAnswers, 'heightCm' | 'weightKg' | 'birthYear'>>) => void;
  setTrainingDays: (days: number) => void;
  reset: () => void;
}

export const INITIAL_ONBOARDING: OnboardingAnswers = {
  cycleTracking: null,
  country: null,
  dietFlags: [],
  goal: null,
  activityLevel: null,
  heightCm: '',
  weightKg: '',
  birthYear: '',
  trainingDays: DEFAULT_TRAINING_DAYS,
};

/** Onboarding answers, held in memory until the final profile save. */
export const useOnboardingStore = create<OnboardingState>()((set) => ({
  ...INITIAL_ONBOARDING,
  setCycleTracking: (cycleTracking) => set({ cycleTracking }),
  setCountry: (country) => set({ country: country.toUpperCase() }),
  toggleDietFlag: (flag) =>
    set((s) => ({
      dietFlags: s.dietFlags.includes(flag)
        ? s.dietFlags.filter((f) => f !== flag)
        : [...s.dietFlags, flag],
    })),
  clearDietFlags: () => set({ dietFlags: [] }),
  setGoal: (goal) => set({ goal }),
  setActivityLevel: (activityLevel) => set({ activityLevel }),
  setBody: (patch) => set(patch),
  setTrainingDays: (trainingDays) => set({ trainingDays }),
  reset: () => set(INITIAL_ONBOARDING),
}));

/** Plain answers (no actions) for saving. */
export function selectOnboardingAnswers(s: OnboardingState): OnboardingAnswers {
  return {
    cycleTracking: s.cycleTracking,
    country: s.country,
    dietFlags: s.dietFlags,
    goal: s.goal,
    activityLevel: s.activityLevel,
    heightCm: s.heightCm,
    weightKg: s.weightKg,
    birthYear: s.birthYear,
    trainingDays: s.trainingDays,
  };
}

/** False when `step` can't be shown yet (earlier answers missing); the screen redirects to step 1. */
export function useOnboardingStepAllowed(step: number): boolean {
  return useOnboardingStore((s) => onboardingStepAllowed(step, s));
}
