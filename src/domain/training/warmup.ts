// Warm-up builder: a short, timed sequence before every workout. Pure and deterministic
// (no randomness): the same workout and options always give the same moves.
// Light cardio first, then dynamic mobility chosen by the workout's main muscle groups.
import type { DatasetMuscle } from './muscles';
import type { EquipmentTier, ExerciseLite } from './types';

export type WarmupMove = {
  /** Exercise slug (supabase/seed/02_exercises.sql or 04_custom_exercises.sql). */
  slug: string;
  name: string;
  seconds: number;
  kind: 'cardio' | 'mobility';
};

export type WarmupFocus = 'lower' | 'upper' | 'full' | 'pilates';

export type WarmupLevel = 'beginner' | 'intermediate' | 'advanced';

export type WarmupOptions = {
  /** Total length, 5–8 minutes (default 6). */
  minutes?: number;
  equipment: EquipmentTier;
  level?: WarmupLevel;
  /** No jumping (e.g. gentle or menstrual-phase days). Pilates workouts are always low impact. */
  lowImpact?: boolean;
};

/** The workout's exercises: muscles and category are enough. */
export type WarmupExercise = Pick<ExerciseLite, 'primaryMuscles' | 'category'>;

export const DEFAULT_WARMUP_MINUTES = 6;
const MIN_MINUTES = 5;
const MAX_MINUTES = 8;
const MIN_MOVE_SECONDS = 30;
const MAX_MOVE_SECONDS = 45;

/** Every move the builder can use, with its display name (checked against the seeds in tests). */
export const WARMUP_MOVES = {
  marching_in_place: 'Marching in Place',
  jumping_jacks: 'Jumping Jacks',
  high_knees: 'High Knees',
  torso_twists: 'Torso Twists',
  shoulder_circles: 'Shoulder Circles',
  arm_circles: 'Arm Circles',
  band_pull_apart: 'Band Pull Apart',
  wall_slides: 'Wall Slides',
  cat_stretch: 'Cat Stretch',
  inchworm: 'Inchworm',
  worlds_greatest_stretch: "World's Greatest Stretch",
  dead_bug: 'Dead Bug',
  leg_swings_front_back: 'Leg Swings (Front/Back)',
  leg_swings_side: 'Leg Swings (Side)',
  standing_hip_circles: 'Standing Hip Circles',
  bodyweight_squat: 'Bodyweight Squat',
  butt_lift_bridge: 'Butt Lift (Bridge)',
  bodyweight_good_morning: 'Bodyweight Good Morning',
} as const;

type MoveSlug = keyof typeof WARMUP_MOVES;

/** Moves that need a resistance band (everything else needs nothing). */
const NEEDS_BAND: ReadonlySet<MoveSlug> = new Set(['band_pull_apart']);
/** Band-free stand-ins, used only when bands are not available. */
const BAND_FREE_STAND_INS: ReadonlySet<MoveSlug> = new Set(['wall_slides']);

const CARDIO: Record<'low' | 'beginner' | 'intermediate', readonly MoveSlug[]> = {
  low: ['marching_in_place', 'torso_twists', 'shoulder_circles'],
  beginner: ['marching_in_place', 'jumping_jacks', 'torso_twists'],
  intermediate: ['jumping_jacks', 'high_knees', 'marching_in_place'],
};

/** Mobility in order of priority per focus. */
const MOBILITY: Record<WarmupFocus, readonly MoveSlug[]> = {
  lower: [
    'leg_swings_front_back',
    'leg_swings_side',
    'standing_hip_circles',
    'bodyweight_squat',
    'butt_lift_bridge',
    'bodyweight_good_morning',
    'worlds_greatest_stretch',
    'inchworm',
    'cat_stretch',
  ],
  upper: [
    'arm_circles',
    'band_pull_apart',
    'wall_slides',
    'cat_stretch',
    'inchworm',
    'shoulder_circles',
    'torso_twists',
    'worlds_greatest_stretch',
    'dead_bug',
  ],
  full: [
    'worlds_greatest_stretch',
    'inchworm',
    'cat_stretch',
    'dead_bug',
    'leg_swings_front_back',
    'arm_circles',
    'bodyweight_squat',
    'standing_hip_circles',
    'torso_twists',
  ],
  pilates: [
    'cat_stretch',
    'dead_bug',
    'worlds_greatest_stretch',
    'inchworm',
    'torso_twists',
    'standing_hip_circles',
    'arm_circles',
    'butt_lift_bridge',
    'leg_swings_front_back',
  ],
};

const LOWER: ReadonlySet<DatasetMuscle> = new Set([
  'quadriceps',
  'hamstrings',
  'glutes',
  'calves',
  'adductors',
  'abductors',
]);
const UPPER: ReadonlySet<DatasetMuscle> = new Set([
  'chest',
  'shoulders',
  'triceps',
  'biceps',
  'lats',
  'middle back',
  'traps',
  'forearms',
  'neck',
]);

/**
 * Which warm-up suits the workout: Pilates when at least half its exercises are Pilates;
 * otherwise by primary muscles: lower or upper when that side has 70 % or more of them, else
 * full body (also for core-only or empty workouts).
 */
export function warmupFocus(exercises: readonly WarmupExercise[]): WarmupFocus {
  if (exercises.length === 0) return 'full';
  const pilates = exercises.filter((e) => e.category === 'pilates').length;
  if (pilates * 2 >= exercises.length) return 'pilates';
  let lower = 0;
  let upper = 0;
  for (const exercise of exercises) {
    for (const muscle of exercise.primaryMuscles) {
      if (LOWER.has(muscle as DatasetMuscle)) lower += 1;
      else if (UPPER.has(muscle as DatasetMuscle)) upper += 1;
    }
  }
  if (lower + upper === 0) return 'full';
  const lowerShare = lower / (lower + upper);
  if (lowerShare >= 0.7) return 'lower';
  if (lowerShare <= 0.3) return 'upper';
  return 'full';
}

function roundTo5(value: number): number {
  return Math.round(value / 5) * 5;
}

/** Splits `total` seconds into moves of 30–45 s (at most `max` moves). */
function split(total: number, max: number): number[] {
  if (total <= 0 || max <= 0) return [];
  const count = Math.min(max, Math.max(1, Math.round(total / 40)));
  const each = Math.min(MAX_MOVE_SECONDS, Math.max(MIN_MOVE_SECONDS, roundTo5(total / count)));
  return Array.from({ length: count }, () => each);
}

/**
 * The warm-up for a workout: 1–2 min of light cardio, then dynamic mobility for its main
 * muscle groups, every move 30–45 s, about `minutes` in total. No duplicates. Band moves only
 * when the user has more than bodyweight equipment (bodyweight gets wall slides instead); no
 * jumping when low impact or Pilates.
 */
export function buildWarmup(
  exercises: readonly WarmupExercise[],
  options: WarmupOptions,
): WarmupMove[] {
  const minutes = Math.min(
    MAX_MINUTES,
    Math.max(MIN_MINUTES, Math.round(options.minutes ?? DEFAULT_WARMUP_MINUTES)),
  );
  const focus = warmupFocus(exercises);
  const level = options.level ?? 'beginner';
  const lowImpact = options.lowImpact === true || focus === 'pilates';
  const bands = options.equipment !== 'bodyweight';
  const allowed = (slug: MoveSlug) =>
    bands ? !BAND_FREE_STAND_INS.has(slug) : !NEEDS_BAND.has(slug);

  const total = minutes * 60;
  const cardioSeconds = minutes <= 5 ? 60 : minutes >= 7 ? 120 : 90;
  const cardioPool = CARDIO[lowImpact ? 'low' : level === 'beginner' ? 'beginner' : 'intermediate'];

  const used = new Set<MoveSlug>();
  const moves: WarmupMove[] = [];
  const add = (slug: MoveSlug, seconds: number, kind: WarmupMove['kind']) => {
    used.add(slug);
    moves.push({ slug, name: WARMUP_MOVES[slug], seconds, kind });
  };

  const cardioMoves = cardioPool.filter(allowed);
  split(cardioSeconds, cardioMoves.length).forEach((seconds, i) =>
    add(cardioMoves[i], seconds, 'cardio'),
  );

  const cardioDone = moves.reduce((n, m) => n + m.seconds, 0);
  const mobilityMoves = MOBILITY[focus].filter((slug) => allowed(slug) && !used.has(slug));
  split(total - cardioDone, mobilityMoves.length).forEach((seconds, i) =>
    add(mobilityMoves[i], seconds, 'mobility'),
  );
  return moves;
}
