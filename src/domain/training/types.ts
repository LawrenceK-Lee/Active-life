// Training engine types. All dates are ISO `YYYY-MM-DD` strings.
import type { Phase } from '@/domain/cycle';

/** The exercise fields the engine needs (a subset of an `exercises` row). */
export type ExerciseLite = {
  slug: string;
  name: string;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  equipment: string | null;
  level: string;
  category: string;
};

export type PlannedExercise = {
  slug: string;
  sets: number;
  /** e.g. "8–10", or a hold such as "30–45 s". */
  reps: string;
  restSeconds: number;
  note?: string;
  /** Target hold per set for timed exercises (premade programs), in seconds. */
  targetSeconds?: number;
};

export type Intensity = 'light' | 'moderate' | 'hard';

export type Finisher = {
  kind: 'mobility' | 'steady_cardio';
  minutes: number;
  note: string;
  /** Suggested catalog exercise for the finisher, when one fits the equipment. */
  slug?: string;
};

export type PlannedDay = {
  date: string;
  /** e.g. "Upper A". */
  title: string;
  /** Dataset muscle names trained as primary movers, in exercise order. */
  focus: string[];
  intensity: Intensity;
  phase: Phase | null;
  exercises: PlannedExercise[];
  finisher?: Finisher;
  tips: string[];
};

export type WeekPlan = {
  /** Monday of the week. */
  weekStart: string;
  /** Training days in date order. */
  days: PlannedDay[];
  /** Dates of the week with no planned day, in date order. */
  restDays: string[];
  /** Set when the days come from a premade program instead of the generator. */
  program?: { id: string; name: string };
};

export type EquipmentTier = 'full_gym' | 'dumbbells' | 'bodyweight';

export type TrainingLevel = 'beginner' | 'intermediate';

export type Goal = 'lose' | 'maintain' | 'gain';

export type GenerateWeekInput = {
  /** A Monday. */
  weekStart: string;
  /** Integer 0–7. */
  daysPerWeek: number;
  level: TrainingLevel;
  equipment: EquipmentTier;
  goal: Goal;
  /** Cycle phase per date; `null` (or a `null` result) means no-cycle mode for that day. */
  phaseFor: ((date: string) => Phase | null) | null;
  seed: number;
};
