// Pure training engine (see docs/SPEC.md §6). No React, no IO.
export {
  CATALOG_ENTRIES,
  COMPOUND_PATTERNS,
  CORE_CATALOG,
  CORE_SLUGS,
  MOVEMENT_PATTERNS,
  NOT_FOR_NOVICES,
  catalogEntry,
  filterForLevel,
  levelAllowed,
  tierAvailable,
  tierDistance,
} from './catalog';
export type { CatalogEntry, MovementPattern } from './catalog';
export { PHASE_TIPS, generateWeek, isCompoundEntry } from './split';
export { alternativesFor, suggestForDate } from './suggest';
export { muscleLoad, toBodyHighlighter } from './load';
export type { BodyHighlight, MuscleLoad } from './load';
export {
  BODY_SLUGS,
  DATASET_MUSCLES,
  MUSCLE_LABELS,
  MUSCLE_TO_BODY_SLUGS,
  isDatasetMuscle,
} from './muscles';
export type { BodySlug, DatasetMuscle } from './muscles';
export type {
  EquipmentTier,
  ExerciseLite,
  Finisher,
  GenerateWeekInput,
  Goal,
  Intensity,
  PlannedDay,
  PlannedExercise,
  TrainingLevel,
  WeekPlan,
} from './types';
export { exerciseMedia, thumbnailPath } from './media';
export type { ExerciseFrame, ExerciseMedia, ExerciseMediaSource } from './media';
