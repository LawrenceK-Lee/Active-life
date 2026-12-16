// Curated core exercises per movement pattern. Every slug is a real row of
// supabase/seed/02_exercises.sql (free-exercise-db); name, equipment, level, category and
// primary muscles are copied from it (catalog.test.ts checks them against the seed).
// Pure TS: no React, no IO.
import type { DatasetMuscle } from './muscles';
import type { EquipmentTier, TrainingLevel } from './types';

export const MOVEMENT_PATTERNS = [
  'squat',
  'hinge',
  'lunge',
  'horizontal_push',
  'vertical_push',
  'horizontal_pull',
  'vertical_pull',
  'biceps',
  'triceps',
  'lateral_delts',
  'chest_fly',
  'calves',
  'glutes',
  'core_flexion',
  'core_stability',
  'conditioning',
  'mobility',
] as const;

export type MovementPattern = (typeof MOVEMENT_PATTERNS)[number];

/** Multi-joint lifts: heavier rep ranges and longer rests. */
export const COMPOUND_PATTERNS: readonly MovementPattern[] = [
  'squat',
  'hinge',
  'lunge',
  'horizontal_push',
  'vertical_push',
  'horizontal_pull',
  'vertical_pull',
];

export type CatalogEntry = {
  slug: string;
  name: string;
  pattern: MovementPattern;
  /**
   * Least equipment needed: `bodyweight` = body only or bands, `dumbbells` = dumbbells or
   * kettlebells, `full_gym` = anything else (barbell, cable, machine, bars, racks).
   */
  tier: EquipmentTier;
  level: TrainingLevel;
  /** Dataset equipment value. */
  equipment: string | null;
  /** Dataset category (strength, stretching, cardio, …). */
  category: string;
  primaryMuscles: readonly DatasetMuscle[];
  /** False for dataset-"beginner" lifts that are really hard for novices (see NOT_FOR_NOVICES). */
  beginnerFriendly: boolean;
};

type Row = Omit<CatalogEntry, 'pattern' | 'beginnerFriendly'>;

function e(
  slug: string,
  name: string,
  tier: EquipmentTier,
  level: TrainingLevel,
  equipment: string | null,
  category: string,
  primaryMuscles: DatasetMuscle[],
): Row {
  return { slug, name, tier, level, equipment, category, primaryMuscles };
}

const ROWS: Record<MovementPattern, Row[]> = {
  squat: [
    e('barbell_squat', 'Barbell Squat', 'full_gym', 'beginner', 'barbell', 'strength', [
      'quadriceps',
    ]),
    e('leg_press', 'Leg Press', 'full_gym', 'beginner', 'machine', 'strength', ['quadriceps']),
    e('goblet_squat', 'Goblet Squat', 'dumbbells', 'beginner', 'kettlebells', 'strength', [
      'quadriceps',
    ]),
    e('dumbbell_squat', 'Dumbbell Squat', 'dumbbells', 'beginner', 'dumbbell', 'strength', [
      'quadriceps',
    ]),
    e('bodyweight_squat', 'Bodyweight Squat', 'bodyweight', 'beginner', 'body only', 'strength', [
      'quadriceps',
    ]),
    e('squats_-_with_bands', 'Squats - With Bands', 'bodyweight', 'beginner', 'bands', 'strength', [
      'quadriceps',
    ]),
  ],
  hinge: [
    e('romanian_deadlift', 'Romanian Deadlift', 'full_gym', 'intermediate', 'barbell', 'strength', [
      'hamstrings',
    ]),
    e('barbell_deadlift', 'Barbell Deadlift', 'full_gym', 'intermediate', 'barbell', 'strength', [
      'lower back',
    ]),
    e('trap_bar_deadlift', 'Trap Bar Deadlift', 'full_gym', 'beginner', 'other', 'strength', [
      'quadriceps',
    ]),
    e('pull_through', 'Pull Through', 'full_gym', 'beginner', 'cable', 'strength', ['glutes']),
    e(
      'stiff-legged_dumbbell_deadlift',
      'Stiff-Legged Dumbbell Deadlift',
      'dumbbells',
      'beginner',
      'dumbbell',
      'strength',
      ['hamstrings'],
    ),
    e(
      'one-arm_kettlebell_swings',
      'One-Arm Kettlebell Swings',
      'dumbbells',
      'intermediate',
      'kettlebells',
      'strength',
      ['hamstrings'],
    ),
    e('band_good_morning', 'Band Good Morning', 'bodyweight', 'beginner', 'bands', 'powerlifting', [
      'hamstrings',
    ]),
  ],
  lunge: [
    e(
      'barbell_walking_lunge',
      'Barbell Walking Lunge',
      'full_gym',
      'beginner',
      'barbell',
      'strength',
      ['quadriceps'],
    ),
    e(
      'split_squat_with_dumbbells',
      'Split Squat with Dumbbells',
      'dumbbells',
      'beginner',
      'dumbbell',
      'strength',
      ['quadriceps'],
    ),
    e('dumbbell_lunges', 'Dumbbell Lunges', 'dumbbells', 'beginner', 'dumbbell', 'strength', [
      'quadriceps',
    ]),
    e(
      'bodyweight_walking_lunge',
      'Bodyweight Walking Lunge',
      'bodyweight',
      'beginner',
      'body only',
      'strength',
      ['quadriceps'],
    ),
    e(
      'step-up_with_knee_raise',
      'Step-up with Knee Raise',
      'bodyweight',
      'beginner',
      'body only',
      'strength',
      ['glutes'],
    ),
  ],
  horizontal_push: [
    e(
      'barbell_bench_press_-_medium_grip',
      'Barbell Bench Press - Medium Grip',
      'full_gym',
      'beginner',
      'barbell',
      'strength',
      ['chest'],
    ),
    e(
      'barbell_incline_bench_press_-_medium_grip',
      'Barbell Incline Bench Press - Medium Grip',
      'full_gym',
      'beginner',
      'barbell',
      'strength',
      ['chest'],
    ),
    e(
      'dumbbell_bench_press',
      'Dumbbell Bench Press',
      'dumbbells',
      'beginner',
      'dumbbell',
      'strength',
      ['chest'],
    ),
    e(
      'incline_dumbbell_press',
      'Incline Dumbbell Press',
      'dumbbells',
      'beginner',
      'dumbbell',
      'strength',
      ['chest'],
    ),
    e('pushups', 'Pushups', 'bodyweight', 'beginner', 'body only', 'strength', ['chest']),
    e('incline_push-up', 'Incline Push-Up', 'bodyweight', 'beginner', 'body only', 'strength', [
      'chest',
    ]),
  ],
  vertical_push: [
    e(
      'standing_military_press',
      'Standing Military Press',
      'full_gym',
      'beginner',
      'barbell',
      'strength',
      ['shoulders'],
    ),
    e(
      'seated_dumbbell_press',
      'Seated Dumbbell Press',
      'dumbbells',
      'beginner',
      'dumbbell',
      'strength',
      ['shoulders'],
    ),
    e(
      'shoulder_press_-_with_bands',
      'Shoulder Press - With Bands',
      'bodyweight',
      'beginner',
      'bands',
      'strength',
      ['shoulders'],
    ),
  ],
  horizontal_pull: [
    e(
      'bent_over_barbell_row',
      'Bent Over Barbell Row',
      'full_gym',
      'beginner',
      'barbell',
      'strength',
      ['middle back'],
    ),
    e('seated_cable_rows', 'Seated Cable Rows', 'full_gym', 'beginner', 'cable', 'strength', [
      'middle back',
    ]),
    e('inverted_row', 'Inverted Row', 'full_gym', 'beginner', 'other', 'strength', ['middle back']),
    e(
      'one-arm_dumbbell_row',
      'One-Arm Dumbbell Row',
      'dumbbells',
      'beginner',
      'dumbbell',
      'strength',
      ['middle back'],
    ),
    e(
      'bent_over_two-dumbbell_row',
      'Bent Over Two-Dumbbell Row',
      'dumbbells',
      'beginner',
      'dumbbell',
      'strength',
      ['middle back'],
    ),
    e('band_pull_apart', 'Band Pull Apart', 'bodyweight', 'beginner', 'bands', 'strength', [
      'shoulders',
    ]),
    e(
      'back_flyes_-_with_bands',
      'Back Flyes - With Bands',
      'bodyweight',
      'beginner',
      'bands',
      'strength',
      ['shoulders'],
    ),
  ],
  vertical_pull: [
    e(
      'wide-grip_lat_pulldown',
      'Wide-Grip Lat Pulldown',
      'full_gym',
      'beginner',
      'cable',
      'strength',
      ['lats'],
    ),
    e(
      'close-grip_front_lat_pulldown',
      'Close-Grip Front Lat Pulldown',
      'full_gym',
      'beginner',
      'cable',
      'strength',
      ['lats'],
    ),
    e('pullups', 'Pullups', 'bodyweight', 'beginner', 'body only', 'strength', ['lats']),
    e('chin-up', 'Chin-Up', 'bodyweight', 'beginner', 'body only', 'strength', ['lats']),
  ],
  biceps: [
    e('barbell_curl', 'Barbell Curl', 'full_gym', 'beginner', 'barbell', 'strength', ['biceps']),
    e(
      'standing_biceps_cable_curl',
      'Standing Biceps Cable Curl',
      'full_gym',
      'beginner',
      'cable',
      'strength',
      ['biceps'],
    ),
    e(
      'dumbbell_bicep_curl',
      'Dumbbell Bicep Curl',
      'dumbbells',
      'beginner',
      'dumbbell',
      'strength',
      ['biceps'],
    ),
    e('hammer_curls', 'Hammer Curls', 'dumbbells', 'beginner', 'dumbbell', 'strength', ['biceps']),
  ],
  triceps: [
    e('triceps_pushdown', 'Triceps Pushdown', 'full_gym', 'beginner', 'cable', 'strength', [
      'triceps',
    ]),
    e(
      'ez-bar_skullcrusher',
      'EZ-Bar Skullcrusher',
      'full_gym',
      'beginner',
      'e-z curl bar',
      'strength',
      ['triceps'],
    ),
    e(
      'standing_dumbbell_triceps_extension',
      'Standing Dumbbell Triceps Extension',
      'dumbbells',
      'beginner',
      'dumbbell',
      'strength',
      ['triceps'],
    ),
    e('bench_dips', 'Bench Dips', 'bodyweight', 'beginner', 'body only', 'strength', ['triceps']),
    e('band_skull_crusher', 'Band Skull Crusher', 'bodyweight', 'beginner', 'bands', 'strength', [
      'triceps',
    ]),
  ],
  lateral_delts: [
    e('face_pull', 'Face Pull', 'full_gym', 'intermediate', 'cable', 'strength', ['shoulders']),
    e('side_lateral_raise', 'Side Lateral Raise', 'dumbbells', 'beginner', 'dumbbell', 'strength', [
      'shoulders',
    ]),
    e('reverse_flyes', 'Reverse Flyes', 'dumbbells', 'beginner', 'dumbbell', 'strength', [
      'shoulders',
    ]),
    e(
      'lateral_raise_-_with_bands',
      'Lateral Raise - With Bands',
      'bodyweight',
      'beginner',
      'bands',
      'strength',
      ['shoulders'],
    ),
  ],
  chest_fly: [
    e('butterfly', 'Butterfly', 'full_gym', 'beginner', 'machine', 'strength', ['chest']),
    e('dumbbell_flyes', 'Dumbbell Flyes', 'dumbbells', 'beginner', 'dumbbell', 'strength', [
      'chest',
    ]),
    e(
      'cross_over_-_with_bands',
      'Cross Over - With Bands',
      'bodyweight',
      'beginner',
      'bands',
      'strength',
      ['chest'],
    ),
  ],
  calves: [
    e(
      'standing_calf_raises',
      'Standing Calf Raises',
      'full_gym',
      'beginner',
      'machine',
      'strength',
      ['calves'],
    ),
    e('seated_calf_raise', 'Seated Calf Raise', 'full_gym', 'beginner', 'machine', 'strength', [
      'calves',
    ]),
    e(
      'standing_dumbbell_calf_raise',
      'Standing Dumbbell Calf Raise',
      'dumbbells',
      'intermediate',
      'dumbbell',
      'strength',
      ['calves'],
    ),
    e(
      'calf_raises_-_with_bands',
      'Calf Raises - With Bands',
      'bodyweight',
      'beginner',
      'bands',
      'strength',
      ['calves'],
    ),
  ],
  glutes: [
    e(
      'barbell_hip_thrust',
      'Barbell Hip Thrust',
      'full_gym',
      'intermediate',
      'barbell',
      'powerlifting',
      ['glutes'],
    ),
    e(
      'barbell_glute_bridge',
      'Barbell Glute Bridge',
      'full_gym',
      'intermediate',
      'barbell',
      'powerlifting',
      ['glutes'],
    ),
    e(
      'single_leg_glute_bridge',
      'Single Leg Glute Bridge',
      'bodyweight',
      'beginner',
      'body only',
      'strength',
      ['glutes'],
    ),
    e('butt_lift_bridge', 'Butt Lift (Bridge)', 'bodyweight', 'beginner', 'body only', 'strength', [
      'glutes',
    ]),
  ],
  core_flexion: [
    e('cable_crunch', 'Cable Crunch', 'full_gym', 'beginner', 'cable', 'strength', ['abdominals']),
    e('reverse_crunch', 'Reverse Crunch', 'bodyweight', 'beginner', 'body only', 'strength', [
      'abdominals',
    ]),
    e('crunches', 'Crunches', 'bodyweight', 'beginner', 'body only', 'strength', ['abdominals']),
  ],
  core_stability: [
    e('pallof_press', 'Pallof Press', 'full_gym', 'beginner', 'cable', 'strength', ['abdominals']),
    e('plank', 'Plank', 'bodyweight', 'beginner', 'body only', 'strength', ['abdominals']),
    e('dead_bug', 'Dead Bug', 'bodyweight', 'beginner', 'body only', 'strength', ['abdominals']),
    e('side_bridge', 'Side Bridge', 'bodyweight', 'beginner', 'body only', 'strength', [
      'abdominals',
    ]),
  ],
  conditioning: [
    e(
      'bicycling_stationary',
      'Bicycling, Stationary',
      'full_gym',
      'beginner',
      'machine',
      'cardio',
      ['quadriceps'],
    ),
    e('rowing_stationary', 'Rowing, Stationary', 'full_gym', 'intermediate', 'machine', 'cardio', [
      'quadriceps',
    ]),
    e('elliptical_trainer', 'Elliptical Trainer', 'full_gym', 'intermediate', 'machine', 'cardio', [
      'quadriceps',
    ]),
    e('shadow_boxing', 'Shadow Boxing', 'bodyweight', 'beginner', 'body only', 'cardio', [
      'shoulders',
    ]),
    e(
      'trail_running_walking',
      'Trail Running/Walking',
      'bodyweight',
      'beginner',
      'body only',
      'cardio',
      ['quadriceps'],
    ),
  ],
  mobility: [
    e(
      'worlds_greatest_stretch',
      "World's Greatest Stretch",
      'bodyweight',
      'intermediate',
      'body only',
      'stretching',
      ['hamstrings'],
    ),
    e('cat_stretch', 'Cat Stretch', 'bodyweight', 'beginner', 'body only', 'stretching', [
      'lower back',
    ]),
    e('childs_pose', "Child's Pose", 'bodyweight', 'beginner', 'body only', 'stretching', [
      'lower back',
    ]),
    e(
      'kneeling_hip_flexor',
      'Kneeling Hip Flexor',
      'bodyweight',
      'beginner',
      'body only',
      'stretching',
      ['quadriceps'],
    ),
    e('90_90_hamstring', '90/90 Hamstring', 'bodyweight', 'beginner', 'body only', 'stretching', [
      'hamstrings',
    ]),
    e('shoulder_stretch', 'Shoulder Stretch', 'bodyweight', 'beginner', 'body only', 'stretching', [
      'shoulders',
    ]),
  ],
};

/**
 * The dataset levels these "beginner", but most novices can't do them well yet: strict
 * pull-ups and chin-ups need a full bodyweight pull, bench dips load the shoulder at end range,
 * and the trap-bar deadlift is a heavy whole-body pull best learnt after a lighter hinge.
 * Beginners get them only when nothing else fits (see filterForLevel); intermediates always can.
 */
export const NOT_FOR_NOVICES: ReadonlySet<string> = new Set([
  'pullups',
  'chin-up',
  'bench_dips',
  'trap_bar_deadlift',
]);

/** Per pattern, in order of preference (most equipment first, staples first within a tier). */
export const CORE_CATALOG = {} as Record<MovementPattern, readonly CatalogEntry[]>;
for (const pattern of MOVEMENT_PATTERNS) {
  CORE_CATALOG[pattern] = ROWS[pattern].map((row): CatalogEntry => ({
    ...row,
    pattern,
    beginnerFriendly: !NOT_FOR_NOVICES.has(row.slug),
  }));
}

/** Every catalog entry, pattern by pattern. */
export const CATALOG_ENTRIES: readonly CatalogEntry[] = MOVEMENT_PATTERNS.flatMap(
  (pattern) => CORE_CATALOG[pattern],
);

/** Every curated slug (form guides are written for exactly these). */
export const CORE_SLUGS: readonly string[] = CATALOG_ENTRIES.map((entry) => entry.slug);

const BY_SLUG = new Map(CATALOG_ENTRIES.map((entry) => [entry.slug, entry]));

export function catalogEntry(slug: string): CatalogEntry | undefined {
  return BY_SLUG.get(slug);
}

const TIER_RANK: Record<EquipmentTier, number> = { bodyweight: 0, dumbbells: 1, full_gym: 2 };

/** bodyweight ⊂ dumbbells ⊂ full_gym: can someone with `equipment` do an entry of `tier`? */
export function tierAvailable(tier: EquipmentTier, equipment: EquipmentTier): boolean {
  return TIER_RANK[tier] <= TIER_RANK[equipment];
}

/**
 * How many tiers below the user's equipment an entry sits: 0 = their own tier,
 * 1 = the next tier down, 2 = bodyweight for a full-gym user.
 */
export function tierDistance(tier: EquipmentTier, equipment: EquipmentTier): number {
  return TIER_RANK[equipment] - TIER_RANK[tier];
}

/** Beginners get beginner entries; intermediates get both. Ignores `beginnerFriendly`. */
export function levelAllowed(entryLevel: TrainingLevel, level: TrainingLevel): boolean {
  return level === 'intermediate' || entryLevel === 'beginner';
}

/**
 * Level filter with fallbacks. Intermediates keep everything. Beginners get beginner-level,
 * beginner-friendly entries; if none, any beginner-level entry; if still none, everything.
 */
export function filterForLevel(
  entries: readonly CatalogEntry[],
  level: TrainingLevel,
): CatalogEntry[] {
  if (level === 'intermediate') return [...entries];
  const beginnerLevel = entries.filter((entry) => entry.level === 'beginner');
  const friendly = beginnerLevel.filter((entry) => entry.beginnerFriendly);
  if (friendly.length > 0) return friendly;
  return beginnerLevel.length > 0 ? beginnerLevel : [...entries];
}
