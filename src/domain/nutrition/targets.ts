// Daily nutrition targets (see docs/SPEC.md §6 Nutrition, §9a). Pure: `today` is passed in.
import type { Phase } from '@/domain/cycle';

export type Sex = 'female' | 'male';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type NutritionGoal = 'lose' | 'maintain' | 'gain';
export type TrainingIntensity = 'none' | 'light' | 'moderate' | 'hard';

/** The macro set the engine plans against. All values are per day (or per slot). */
export type MacroSet = {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fibre_g: number;
  iron_mg: number;
};

export type Targets = MacroSet & {
  /** True when body metrics were missing and defaults were used. */
  estimated: boolean;
};

export type TargetsInput = {
  sex: Sex | null;
  birthYear: number | null;
  heightCm: number | null;
  weightKg: number | null;
  /** `null` falls back to 'light' and marks the result as estimated. */
  activityLevel: ActivityLevel | null;
  /** `null` means maintain. */
  goal: NutritionGoal | null;
  /** ISO `YYYY-MM-DD`; only its year is used (age = year − birthYear). */
  today: string;
  trainingIntensity: TrainingIntensity;
  cycleEnabled: boolean;
  phase: Phase | null;
};

export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export const GOAL_FACTORS: Record<NutritionGoal, number> = {
  lose: 0.85,
  maintain: 1,
  gain: 1.1,
};

export const TRAINING_KCAL: Record<TrainingIntensity, number> = {
  none: 0,
  light: 100,
  moderate: 150,
  hard: 200,
};

/**
 * Extra energy in the luteal phase. An estimate: studies report resting energy expenditure
 * rising by roughly 2–10% after ovulation; +100 kcal is a modest, commonly cited figure,
 * not a measured value for this user.
 */
export const LUTEAL_KCAL = 100;

/** Mifflin-St Jeor sex constants; `null` sex uses the midpoint of +5 and −161. */
const SEX_CONSTANT = { male: 5, female: -161, unknown: -78 } as const;

const DEFAULT_KCAL = 2000;
const DEFAULT_PROTEIN_G = 90;
const MIN_PROTEIN_G = 50;
const FAT_SHARE = 0.3;

export function bmrMifflinStJeor(
  sex: Sex | null,
  weightKg: number,
  heightCm: number,
  age: number,
): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + SEX_CONSTANT[sex ?? 'unknown'];
}

const roundTo10 = (n: number) => Math.round(n / 10) * 10;

function positive(n: number | null): n is number {
  return n !== null && Number.isFinite(n) && n > 0;
}

export function dailyTargets(input: TargetsInput): Targets {
  const goalFactor = GOAL_FACTORS[input.goal ?? 'maintain'];
  const training = input.trainingIntensity !== 'none';
  const luteal = input.cycleEnabled && input.phase === 'luteal';
  const extraKcal = TRAINING_KCAL[input.trainingIntensity] + (luteal ? LUTEAL_KCAL : 0);

  const year = Number(input.today.slice(0, 4));
  const hasMetrics =
    positive(input.birthYear) && positive(input.heightCm) && positive(input.weightKg);

  let kcal: number;
  let protein: number;
  if (hasMetrics) {
    const age = Math.max(0, year - input.birthYear!);
    const bmr = bmrMifflinStJeor(input.sex, input.weightKg!, input.heightCm!, age);
    const tdee = bmr * ACTIVITY_FACTORS[input.activityLevel ?? 'light'];
    kcal = tdee * goalFactor + extraKcal;
    protein = Math.max(MIN_PROTEIN_G, input.weightKg! * (training ? 1.6 : 1.2));
  } else {
    kcal = DEFAULT_KCAL * goalFactor + extraKcal;
    protein = DEFAULT_PROTEIN_G;
  }

  kcal = roundTo10(kcal);
  const protein_g = Math.round(protein);
  const fat_g = Math.round((kcal * FAT_SHARE) / 9);
  const carbs_g = Math.max(0, Math.round((kcal - protein_g * 4 - fat_g * 9) / 4));

  return {
    kcal,
    protein_g,
    carbs_g,
    fat_g,
    fibre_g: input.sex === 'male' ? 30 : 25,
    iron_mg: input.cycleEnabled ? 18 : 8,
    estimated: !hasMetrics || input.activityLevel === null,
  };
}
