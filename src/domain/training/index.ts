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
export { PHASE_TIPS, generateWeek, isCompoundEntry, trainingOffsets } from './split';
export { alternativesFor, suggestForDate } from './suggest';
export { muscleLoad, toBodyHighlighter } from './load';
export type { BodyHighlight, MuscleLoad } from './load';
export {
  BODY_SLUGS,
  DATASET_MUSCLES,
  MUSCLE_LABELS,
  MUSCLE_TO_BODY_SLUGS,
  bodyFigureFor,
  isDatasetMuscle,
} from './muscles';
export type { BodyFigure, BodySlug, DatasetMuscle } from './muscles';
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
export { buildWarmup, warmupFocus, WARMUP_MOVES, DEFAULT_WARMUP_MINUTES } from './warmup';
export type { WarmupFocus, WarmupLevel, WarmupMove, WarmupOptions } from './warmup';
export { PROGRAMS, PROGRAM_LEVELS, programById, programSlugs } from './programs';
export type {
  Program,
  ProgramDay,
  ProgramEquipment,
  ProgramExercise,
  ProgramGoal,
  ProgramLevel,
} from './programs';
export {
  planWeek,
  programOffsets,
  programTargetLabel,
  programWeek,
  programWeekIndex,
  programWeekdays,
} from './programWeek';
export type { PlanWeekInput, ProgramWeekInput } from './programWeek';
