// Muscle names from free-exercise-db mapped to react-native-body-highlighter slugs.
// Pure TS: no React, no IO.

/**
 * Every distinct muscle name in free-exercise-db's dist/exercises.json
 * (primaryMuscles ∪ secondaryMuscles, 887 exercises), computed from the JSON.
 */
export const DATASET_MUSCLES = [
  'abdominals',
  'abductors',
  'adductors',
  'biceps',
  'calves',
  'chest',
  'forearms',
  'glutes',
  'hamstrings',
  'lats',
  'lower back',
  'middle back',
  'neck',
  'quadriceps',
  'shoulders',
  'traps',
  'triceps',
] as const;

export type DatasetMuscle = (typeof DATASET_MUSCLES)[number];

/**
 * Body part slugs of react-native-body-highlighter@3.2.0
 * (the `Slug` type in dist/index.d.ts, duplicates removed).
 */
export const BODY_SLUGS = [
  'abs',
  'adductors',
  'ankles',
  'biceps',
  'calves',
  'chest',
  'deltoids',
  'feet',
  'forearm',
  'gluteal',
  'hair',
  'hamstring',
  'hands',
  'head',
  'knees',
  'lower-back',
  'neck',
  'obliques',
  'quadriceps',
  'tibialis',
  'trapezius',
  'triceps',
  'upper-back',
] as const;

export type BodySlug = (typeof BODY_SLUGS)[number];

/** Which highlighter regions light up for each dataset muscle. */
export const MUSCLE_TO_BODY_SLUGS: Record<DatasetMuscle, readonly BodySlug[]> = {
  abdominals: ['abs', 'obliques'],
  // No hip-abductor region in the highlighter; the glute medius sits under "gluteal".
  abductors: ['gluteal'],
  adductors: ['adductors'],
  biceps: ['biceps'],
  calves: ['calves'],
  chest: ['chest'],
  forearms: ['forearm'],
  glutes: ['gluteal'],
  hamstrings: ['hamstring'],
  // The highlighter's "upper-back" region covers lats and mid back.
  lats: ['upper-back'],
  'lower back': ['lower-back'],
  'middle back': ['upper-back'],
  neck: ['neck'],
  quadriceps: ['quadriceps'],
  shoulders: ['deltoids'],
  traps: ['trapezius'],
  triceps: ['triceps'],
};

/** Human labels for dataset muscles. */
export const MUSCLE_LABELS: Record<DatasetMuscle, string> = {
  abdominals: 'Abs',
  abductors: 'Abductors',
  adductors: 'Adductors',
  biceps: 'Biceps',
  calves: 'Calves',
  chest: 'Chest',
  forearms: 'Forearms',
  glutes: 'Glutes',
  hamstrings: 'Hamstrings',
  lats: 'Lats',
  'lower back': 'Lower back',
  'middle back': 'Middle back',
  neck: 'Neck',
  quadriceps: 'Quads',
  shoulders: 'Shoulders',
  traps: 'Traps',
  triceps: 'Triceps',
};

export function isDatasetMuscle(name: string): name is DatasetMuscle {
  return (DATASET_MUSCLES as readonly string[]).includes(name);
}

export type BodyFigure = 'female' | 'male';

/** Which body figure the heat map draws: the profile's sex, else female when cycle tracking is on. */
export function bodyFigureFor(sex: BodyFigure | null, cycleTrackingOn: boolean): BodyFigure {
  if (sex) return sex;
  return cycleTrackingOn ? 'female' : 'male';
}
