// Premade training programs by fitness stage. Typed data, no IO. Every slug is a row of
// supabase/seed/02_exercises.sql or 04_custom_exercises.sql (programs.test.ts checks them, and
// that beginner programs use beginner-friendly moves). Conventional programming; not medical
// advice.
import type { EquipmentTier, Intensity } from './types';

export type ProgramLevel = 'beginner' | 'intermediate' | 'advanced';

export type ProgramGoal = 'general' | 'strength' | 'muscle' | 'pilates' | 'gentle' | 'conditioning';

/** What the program needs, for display and filtering. */
export type ProgramEquipment = 'bodyweight' | 'mat' | 'dumbbells' | 'gym' | 'barbell';

export type ProgramExercise = {
  slug: string;
  sets: number;
  /** Reps per set: a fixed number or a [low, high] range. Absent for timed exercises. */
  reps?: number | readonly [number, number];
  /** Seconds per set, for timed exercises (holds, intervals). */
  seconds?: number;
  restSeconds: number;
  note?: string;
  /** Multi-joint lift (heavier scheme; ramp-up note on ovulatory days). Catalog slugs use the catalog. */
  compound?: boolean;
  /** Plyometric or cardio work, left out on menstrual days like the generator does. */
  highImpact?: boolean;
};

export type ProgramDay = { title: string; exercises: readonly ProgramExercise[] };

export type Program = {
  /** Stable id stored on the profile (`profiles.active_program_id`). */
  id: string;
  name: string;
  level: ProgramLevel;
  goal: ProgramGoal;
  equipment: ProgramEquipment;
  /** Equipment tier for warm-ups and swaps. */
  tier: EquipmentTier;
  daysPerWeek: number;
  minutesPerSession: number;
  /** Default day intensity in no-cycle mode. */
  intensity: Intensity;
  description: string;
  days: readonly ProgramDay[];
};

type Extra = Pick<ProgramExercise, 'note' | 'compound' | 'highImpact'>;

/** Rep-based exercise. */
function r(
  slug: string,
  sets: number,
  reps: number | readonly [number, number],
  restSeconds: number,
  extra: Extra = {},
): ProgramExercise {
  return { slug, sets, reps, restSeconds, ...extra };
}

/** Timed exercise. */
function t(
  slug: string,
  sets: number,
  seconds: number,
  restSeconds: number,
  extra: Extra = {},
): ProgramExercise {
  return { slug, sets, seconds, restSeconds, ...extra };
}

const EACH_LEG = { note: 'Reps are per leg.' };
const EACH_SIDE = { note: 'Reps are per side.' };
const PROGRESS = { note: 'Add 2.5 kg next time when every set hits 5 reps.' };

export const PROGRAMS: readonly Program[] = [
  // ---------------------------------------------------------------- Beginner
  {
    id: 'first-steps-full-body',
    name: 'First Steps Full Body',
    level: 'beginner',
    goal: 'general',
    equipment: 'bodyweight',
    tier: 'bodyweight',
    daysPerWeek: 3,
    minutesPerSession: 30,
    intensity: 'moderate',
    description: 'Three short whole-body sessions at home to learn the basic movements.',
    days: [
      {
        title: 'Full Body A',
        exercises: [
          r('bodyweight_squat', 3, [10, 12], 60),
          r('incline_push-up', 3, [8, 12], 60),
          r('butt_lift_bridge', 3, [12, 15], 60),
          r('pilates_bird_dog', 2, [8, 10], 45, EACH_SIDE),
          t('plank', 3, 20, 45),
        ],
      },
      {
        title: 'Full Body B',
        exercises: [
          r('step-up_with_knee_raise', 3, [8, 10], 60, EACH_LEG),
          r('incline_push-up', 3, [8, 12], 60),
          r('single_leg_glute_bridge', 2, [8, 10], 60, EACH_LEG),
          t('side_bridge', 2, 20, 45, { note: 'Time is per side.' }),
          r('reverse_crunch', 2, [10, 12], 45),
        ],
      },
      {
        title: 'Full Body C',
        exercises: [
          r('bodyweight_walking_lunge', 3, [8, 10], 60, EACH_LEG),
          r('pushups', 3, [5, 8], 60, { note: 'Use a bench or wall to make it easier.' }),
          r('butt_lift_bridge', 3, 15, 60),
          r('dead_bug', 2, [8, 10], 45, EACH_SIDE),
          t('plank', 3, 25, 45),
        ],
      },
    ],
  },
  {
    id: 'gym-foundations',
    name: 'Gym Foundations',
    level: 'beginner',
    goal: 'strength',
    equipment: 'gym',
    tier: 'full_gym',
    daysPerWeek: 3,
    minutesPerSession: 45,
    intensity: 'moderate',
    description: 'Machines and dumbbells to build confidence and strength in the gym.',
    days: [
      {
        title: 'Foundations A',
        exercises: [
          r('leg_press', 3, [10, 12], 90),
          r('seated_cable_rows', 3, [10, 12], 90),
          r('dumbbell_bench_press', 3, [8, 12], 90),
          r('side_lateral_raise', 2, [12, 15], 60),
          t('plank', 2, 30, 45),
        ],
      },
      {
        title: 'Foundations B',
        exercises: [
          r('goblet_squat', 3, [10, 12], 90),
          r('wide-grip_lat_pulldown', 3, [10, 12], 90),
          r('seated_dumbbell_press', 3, [8, 12], 90),
          r('stiff-legged_dumbbell_deadlift', 3, [10, 12], 90),
          r('dead_bug', 2, 10, 45, EACH_SIDE),
        ],
      },
      {
        title: 'Foundations C',
        exercises: [
          r('leg_press', 3, 12, 90),
          r('one-arm_dumbbell_row', 3, [10, 12], 90, { note: 'Reps are per arm.' }),
          r('incline_dumbbell_press', 3, [10, 12], 90),
          r('pull_through', 3, [12, 15], 90),
          r('standing_calf_raises', 2, [12, 15], 60),
          r('cable_crunch', 2, [12, 15], 60),
        ],
      },
    ],
  },
  {
    id: 'pilates-foundations',
    name: 'Pilates Foundations',
    level: 'beginner',
    goal: 'pilates',
    equipment: 'mat',
    tier: 'bodyweight',
    daysPerWeek: 3,
    minutesPerSession: 25,
    intensity: 'moderate',
    description: 'Classical mat basics for core control, posture and steady breathing.',
    days: [
      {
        title: 'Core Basics',
        exercises: [
          r('pilates_toe_taps', 2, 10, 30, EACH_SIDE),
          t('pilates_hundred', 1, 60, 30),
          r('pilates_single_leg_stretch', 2, 10, 30),
          r('pilates_shoulder_bridge', 2, 8, 30),
          r('pilates_spine_stretch_forward', 2, 5, 30),
          r('pilates_bird_dog', 2, 8, 30, EACH_SIDE),
        ],
      },
      {
        title: 'Hips & Glutes',
        exercises: [
          r('pilates_shoulder_bridge', 2, 10, 30),
          r('pilates_clamshell', 2, 12, 30, EACH_SIDE),
          r('pilates_side_lying_leg_lifts', 2, 12, 30, EACH_SIDE),
          r('pilates_single_leg_circles', 2, 5, 30, { note: 'Five each way, per leg.' }),
          r('pilates_swan', 2, 6, 30),
          r('pilates_mermaid', 2, 4, 30, EACH_SIDE),
        ],
      },
      {
        title: 'Spine & Balance',
        exercises: [
          t('pilates_hundred', 1, 60, 30),
          r('pilates_rolling_like_a_ball', 2, 8, 30),
          r('pilates_saw', 2, 6, 30, EACH_SIDE),
          r('pilates_spine_stretch_forward', 2, 5, 30),
          t('pilates_plank', 2, 20, 30),
          r('pilates_bird_dog', 2, 8, 30, EACH_SIDE),
        ],
      },
    ],
  },
  {
    id: 'gentle-strength',
    name: 'Gentle Strength',
    level: 'beginner',
    goal: 'gentle',
    equipment: 'bodyweight',
    tier: 'bodyweight',
    daysPerWeek: 2,
    minutesPerSession: 30,
    intensity: 'light',
    description:
      'Low-impact strength and mobility for low-energy days, your period or a return after a break.',
    days: [
      {
        title: 'Gentle A',
        exercises: [
          r('bodyweight_squat', 2, [8, 10], 60),
          r('incline_push-up', 2, [8, 10], 60),
          r('butt_lift_bridge', 2, [10, 12], 60),
          r('pilates_bird_dog', 2, [6, 8], 45, EACH_SIDE),
          r('dead_bug', 2, [6, 8], 45, EACH_SIDE),
          t('childs_pose', 1, 45, 0),
        ],
      },
      {
        title: 'Gentle B',
        exercises: [
          r('step-up_with_knee_raise', 2, [6, 8], 60, EACH_LEG),
          r('pilates_clamshell', 2, [10, 12], 45, EACH_SIDE),
          r('pilates_side_lying_leg_lifts', 2, 10, 45, EACH_SIDE),
          r('pilates_swan', 2, 5, 45),
          t('pilates_plank', 2, 15, 45),
          t('cat_stretch', 1, 45, 0),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ Intermediate
  {
    id: 'upper-lower',
    name: 'Upper / Lower',
    level: 'intermediate',
    goal: 'muscle',
    equipment: 'gym',
    tier: 'full_gym',
    daysPerWeek: 4,
    minutesPerSession: 60,
    intensity: 'moderate',
    description: 'Four gym days alternating upper and lower body for strength and size.',
    days: [
      {
        title: 'Upper A',
        exercises: [
          r('barbell_bench_press_-_medium_grip', 4, [6, 8], 150),
          r('bent_over_barbell_row', 4, [6, 8], 150),
          r('seated_dumbbell_press', 3, [8, 10], 90),
          r('wide-grip_lat_pulldown', 3, [10, 12], 90),
          r('dumbbell_bicep_curl', 3, [10, 12], 60),
          r('triceps_pushdown', 3, [10, 12], 60),
        ],
      },
      {
        title: 'Lower A',
        exercises: [
          r('barbell_squat', 4, [6, 8], 180),
          r('romanian_deadlift', 3, [8, 10], 120),
          r('split_squat_with_dumbbells', 3, [8, 10], 90, EACH_LEG),
          r('barbell_hip_thrust', 3, [10, 12], 90),
          r('standing_calf_raises', 3, [12, 15], 60),
          t('plank', 3, 45, 45),
        ],
      },
      {
        title: 'Upper B',
        exercises: [
          r('standing_military_press', 4, [6, 8], 150),
          r('pullups', 3, [6, 10], 120),
          r('incline_dumbbell_press', 3, [8, 12], 90),
          r('seated_cable_rows', 3, [10, 12], 90),
          r('face_pull', 3, [12, 15], 60),
          r('hammer_curls', 3, [10, 12], 60),
          r('ez-bar_skullcrusher', 3, [10, 12], 60),
        ],
      },
      {
        title: 'Lower B',
        exercises: [
          r('barbell_deadlift', 4, 5, 180),
          r('leg_press', 3, [10, 12], 120),
          r('barbell_walking_lunge', 3, 10, 90, EACH_LEG),
          r('barbell_glute_bridge', 3, [10, 12], 90),
          r('seated_calf_raise', 3, [12, 15], 60),
          r('cable_crunch', 3, [12, 15], 60),
        ],
      },
    ],
  },
  {
    id: 'push-pull-legs',
    name: 'Push Pull Legs',
    level: 'intermediate',
    goal: 'muscle',
    equipment: 'gym',
    tier: 'full_gym',
    daysPerWeek: 3,
    minutesPerSession: 60,
    intensity: 'moderate',
    description: 'The classic three-day split: pushing, pulling and legs on their own days.',
    days: [
      {
        title: 'Push',
        exercises: [
          r('barbell_bench_press_-_medium_grip', 4, [6, 8], 150),
          r('seated_dumbbell_press', 3, [8, 10], 90),
          r('incline_dumbbell_press', 3, [10, 12], 90),
          r('side_lateral_raise', 3, [12, 15], 60),
          r('triceps_pushdown', 3, [10, 12], 60),
        ],
      },
      {
        title: 'Pull',
        exercises: [
          r('wide-grip_lat_pulldown', 4, [8, 10], 120),
          r('bent_over_barbell_row', 4, [6, 8], 150),
          r('seated_cable_rows', 3, [10, 12], 90),
          r('face_pull', 3, [12, 15], 60),
          r('barbell_curl', 3, [8, 10], 60),
          r('hammer_curls', 2, [10, 12], 60),
        ],
      },
      {
        title: 'Legs',
        exercises: [
          r('barbell_squat', 4, [6, 8], 180),
          r('romanian_deadlift', 3, [8, 10], 120),
          r('leg_press', 3, [10, 12], 120),
          r('dumbbell_lunges', 3, 10, 90, EACH_LEG),
          r('standing_calf_raises', 3, [12, 15], 60),
          r('cable_crunch', 3, [12, 15], 60),
        ],
      },
    ],
  },
  {
    id: 'home-dumbbell-builder',
    name: 'Home Dumbbell Builder',
    level: 'intermediate',
    goal: 'muscle',
    equipment: 'dumbbells',
    tier: 'dumbbells',
    daysPerWeek: 3,
    minutesPerSession: 45,
    intensity: 'moderate',
    description: 'Three full-body dumbbell sessions to build muscle at home.',
    days: [
      {
        title: 'Dumbbell A',
        exercises: [
          r('goblet_squat', 4, [8, 12], 90),
          r('dumbbell_bench_press', 4, [8, 12], 90),
          r('one-arm_dumbbell_row', 4, [8, 12], 90, { note: 'Reps are per arm.' }),
          r('side_lateral_raise', 3, [12, 15], 60),
          r('dumbbell_bicep_curl', 3, [10, 12], 60),
          t('plank', 3, 40, 45),
        ],
      },
      {
        title: 'Dumbbell B',
        exercises: [
          r('stiff-legged_dumbbell_deadlift', 4, [8, 12], 90),
          r('seated_dumbbell_press', 4, [8, 10], 90),
          r('bent_over_two-dumbbell_row', 3, [10, 12], 90),
          r('split_squat_with_dumbbells', 3, [8, 10], 90, EACH_LEG),
          r('standing_dumbbell_triceps_extension', 3, [10, 12], 60),
          r('dead_bug', 3, 10, 45, EACH_SIDE),
        ],
      },
      {
        title: 'Dumbbell C',
        exercises: [
          r('dumbbell_squat', 3, [10, 12], 90),
          r('incline_dumbbell_press', 3, [8, 12], 90),
          r('dumbbell_lunges', 3, 10, 90, EACH_LEG),
          r('reverse_flyes', 3, [12, 15], 60),
          r('hammer_curls', 3, [10, 12], 60),
          r('standing_dumbbell_calf_raise', 3, [12, 15], 60),
          t('side_bridge', 2, 30, 45, { note: 'Time is per side.' }),
        ],
      },
    ],
  },
  {
    id: 'pilates-core-posture',
    name: 'Pilates Core & Posture',
    level: 'intermediate',
    goal: 'pilates',
    equipment: 'mat',
    tier: 'bodyweight',
    daysPerWeek: 3,
    minutesPerSession: 35,
    intensity: 'moderate',
    description: 'A fuller mat series for a strong centre, a mobile spine and upright posture.',
    days: [
      {
        title: 'Powerhouse',
        exercises: [
          t('pilates_hundred', 1, 90, 30),
          r('pilates_roll_up', 2, 6, 30),
          r('pilates_single_leg_stretch', 2, 10, 30),
          r('pilates_double_leg_stretch', 2, 8, 30),
          r('pilates_criss_cross', 2, 10, 30),
          r('pilates_teaser_prep', 2, 6, 30),
          t('pilates_plank', 2, 40, 30),
        ],
      },
      {
        title: 'Back & Posture',
        exercises: [
          r('pilates_swan', 3, 6, 30),
          t('pilates_swimming', 2, 30, 30),
          r('pilates_bird_dog', 2, 10, 30, EACH_SIDE),
          r('pilates_spine_stretch_forward', 2, 6, 30),
          r('pilates_saw', 2, 8, 30, EACH_SIDE),
          r('wall_slides', 2, 10, 30),
          r('pilates_mermaid', 2, 6, 30, EACH_SIDE),
        ],
      },
      {
        title: 'Hips & Balance',
        exercises: [
          r('pilates_shoulder_bridge', 3, 10, 30),
          r('pilates_single_leg_circles', 2, 8, 30, { note: 'Eight each way, per leg.' }),
          r('pilates_side_lying_leg_lifts', 3, 15, 30, EACH_SIDE),
          r('pilates_clamshell', 2, 15, 30, EACH_SIDE),
          r('pilates_leg_pull_front', 2, 8, 30, EACH_LEG),
          r('pilates_rolling_like_a_ball', 2, 10, 30),
        ],
      },
    ],
  },
  // ---------------------------------------------------------------- Advanced
  {
    id: 'push-pull-legs-x2',
    name: 'Push Pull Legs ×2',
    level: 'advanced',
    goal: 'muscle',
    equipment: 'gym',
    tier: 'full_gym',
    daysPerWeek: 6,
    minutesPerSession: 75,
    intensity: 'hard',
    description:
      'Six days a week: each muscle twice, with a heavy and a volume version of each day.',
    days: [
      {
        title: 'Push A (heavy)',
        exercises: [
          r('barbell_bench_press_-_medium_grip', 5, 5, 180),
          r('standing_military_press', 4, [6, 8], 150),
          r('incline_dumbbell_press', 3, [8, 10], 90),
          r('side_lateral_raise', 4, [12, 15], 60),
          r('triceps_pushdown', 3, [10, 12], 60),
          r('ez-bar_skullcrusher', 3, [8, 10], 60),
        ],
      },
      {
        title: 'Pull A (heavy)',
        exercises: [
          r('barbell_deadlift', 4, 5, 180),
          r('pullups', 4, [6, 10], 120),
          r('bent_over_barbell_row', 4, [6, 8], 150),
          r('face_pull', 3, 15, 60),
          r('barbell_curl', 3, [8, 10], 60),
          r('hammer_curls', 3, [10, 12], 60),
        ],
      },
      {
        title: 'Legs A (heavy)',
        exercises: [
          r('barbell_squat', 5, 5, 180),
          r('romanian_deadlift', 4, 8, 150),
          r('split_squat_with_dumbbells', 3, [8, 10], 90, EACH_LEG),
          r('barbell_hip_thrust', 3, [8, 10], 90),
          r('standing_calf_raises', 4, [10, 12], 60),
          r('cable_crunch', 3, [12, 15], 60),
        ],
      },
      {
        title: 'Push B (volume)',
        exercises: [
          r('barbell_incline_bench_press_-_medium_grip', 4, [6, 8], 150),
          r('seated_dumbbell_press', 4, [8, 10], 90),
          r('dumbbell_bench_press', 3, [10, 12], 90),
          r('butterfly', 3, [12, 15], 60),
          r('side_lateral_raise', 3, 15, 60),
          r('standing_dumbbell_triceps_extension', 3, [10, 12], 60),
        ],
      },
      {
        title: 'Pull B (volume)',
        exercises: [
          r('wide-grip_lat_pulldown', 4, [8, 10], 120),
          r('seated_cable_rows', 4, [8, 10], 120),
          r('one-arm_dumbbell_row', 3, [10, 12], 90, { note: 'Reps are per arm.' }),
          r('reverse_flyes', 3, [12, 15], 60),
          r('standing_biceps_cable_curl', 3, [10, 12], 60),
          r('dumbbell_bicep_curl', 3, 12, 60),
        ],
      },
      {
        title: 'Legs B (volume)',
        exercises: [
          r('leg_press', 4, [10, 12], 120),
          r('trap_bar_deadlift', 4, [6, 8], 150),
          r('barbell_walking_lunge', 3, 10, 90, EACH_LEG),
          r('barbell_glute_bridge', 3, [10, 12], 90),
          r('seated_calf_raise', 4, [12, 15], 60),
          t('plank', 3, 60, 45),
        ],
      },
    ],
  },
  {
    id: 'strength-5x5',
    name: 'Strength 5×5',
    level: 'advanced',
    goal: 'strength',
    equipment: 'barbell',
    tier: 'full_gym',
    daysPerWeek: 3,
    minutesPerSession: 60,
    intensity: 'hard',
    description:
      'Two alternating barbell days of heavy compound lifts, adding weight session by session.',
    days: [
      {
        title: 'Workout A',
        exercises: [
          r('barbell_squat', 5, 5, 180, PROGRESS),
          r('barbell_bench_press_-_medium_grip', 5, 5, 180, PROGRESS),
          r('bent_over_barbell_row', 5, 5, 180, PROGRESS),
        ],
      },
      {
        title: 'Workout B',
        exercises: [
          r('barbell_squat', 5, 5, 180, PROGRESS),
          r('standing_military_press', 5, 5, 180, PROGRESS),
          r('barbell_deadlift', 1, 5, 180, {
            note: 'One heavy set after warm-up sets. Add 5 kg next time if all 5 reps are clean.',
          }),
        ],
      },
    ],
  },
  {
    id: 'athletic-conditioning',
    name: 'Athletic Conditioning',
    level: 'advanced',
    goal: 'conditioning',
    equipment: 'gym',
    tier: 'full_gym',
    daysPerWeek: 4,
    minutesPerSession: 50,
    intensity: 'hard',
    description: 'Power, speed and engine: plyometrics, heavy lifts and conditioning intervals.',
    days: [
      {
        title: 'Power Lower',
        exercises: [
          r('freehand_jump_squat', 4, 5, 90, { highImpact: true, compound: true }),
          r('barbell_squat', 4, 5, 150),
          r('front_box_jump', 4, 5, 90, { highImpact: true, note: 'Step down, do not jump down.' }),
          r('romanian_deadlift', 3, 8, 120),
          r('split_jump', 3, 6, 90, { highImpact: true, note: 'Reps are per leg.' }),
          t('plank', 3, 45, 45),
        ],
      },
      {
        title: 'Power Upper',
        exercises: [
          r('barbell_bench_press_-_medium_grip', 4, 5, 150),
          r('pullups', 4, [6, 8], 120),
          r('one-arm_kettlebell_swings', 4, 15, 60),
          t('mountain_climbers', 3, 30, 30, { highImpact: true }),
          r('face_pull', 3, 15, 60),
          t('shadow_boxing', 3, 60, 30, { highImpact: true }),
        ],
      },
      {
        title: 'Speed & Agility',
        exercises: [
          r('lateral_bound', 4, 6, 60, { highImpact: true, note: 'Reps are per side.' }),
          r('burpees', 3, 10, 60, { highImpact: true }),
          r('dumbbell_lunges', 3, 10, 90, EACH_LEG),
          r('star_jump', 3, 8, 60, { highImpact: true }),
          t('side_bridge', 3, 30, 30, { note: 'Time is per side.' }),
          t('rowing_stationary', 1, 600, 0, { highImpact: true, note: 'Steady but strong pace.' }),
        ],
      },
      {
        title: 'Strength Endurance',
        exercises: [
          r('trap_bar_deadlift', 4, 5, 150),
          r('incline_dumbbell_press', 3, [8, 10], 90),
          r('bent_over_two-dumbbell_row', 3, 10, 90),
          r('goblet_squat', 3, 12, 90),
          r('knee_tuck_jump', 3, 6, 60, { highImpact: true }),
          t('bicycling_stationary', 1, 720, 0, {
            highImpact: true,
            note: 'Easy to moderate pace.',
          }),
        ],
      },
    ],
  },
];

const BY_ID = new Map(PROGRAMS.map((program) => [program.id, program]));

/** The program with `id`, or undefined (ids stored on profiles are validated here, not in SQL). */
export function programById(id: string | null | undefined): Program | undefined {
  return id ? BY_ID.get(id) : undefined;
}

export const PROGRAM_LEVELS: readonly ProgramLevel[] = ['beginner', 'intermediate', 'advanced'];

/** Every exercise slug used by any program, sorted. */
export function programSlugs(): string[] {
  const slugs = new Set<string>();
  for (const program of PROGRAMS) {
    for (const day of program.days) for (const e of day.exercises) slugs.add(e.slug);
  }
  return [...slugs].sort();
}
