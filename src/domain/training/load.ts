// Muscle load for the heat map (see docs/SPEC.md §6): Σ sets × (1.0 primary, 0.5 secondary),
// normalised so the most loaded muscle is 1. Pure TS.
import {
  BODY_SLUGS,
  MUSCLE_TO_BODY_SLUGS,
  isDatasetMuscle,
  type BodySlug,
  type DatasetMuscle,
} from './muscles';
import type { ExerciseLite } from './types';

export type MuscleLoad = Partial<Record<DatasetMuscle, number>>;

const PRIMARY_WEIGHT = 1;
const SECONDARY_WEIGHT = 0.5;

/**
 * Normalised load per dataset muscle (0–1, max exactly 1). A muscle listed as both primary
 * and secondary of one exercise counts once, as primary. Unknown muscle names and
 * non-positive set counts are ignored; nothing loaded gives {}.
 */
export function muscleLoad(items: readonly { exercise: ExerciseLite; sets: number }[]): MuscleLoad {
  const raw = new Map<DatasetMuscle, number>();
  for (const { exercise, sets } of items) {
    if (!Number.isFinite(sets) || sets <= 0) continue;
    const weights = new Map<DatasetMuscle, number>();
    for (const name of exercise.secondaryMuscles) {
      if (isDatasetMuscle(name)) weights.set(name, SECONDARY_WEIGHT);
    }
    for (const name of exercise.primaryMuscles) {
      if (isDatasetMuscle(name)) weights.set(name, PRIMARY_WEIGHT);
    }
    for (const [muscle, weight] of weights) {
      raw.set(muscle, (raw.get(muscle) ?? 0) + sets * weight);
    }
  }
  const max = Math.max(0, ...raw.values());
  if (max <= 0) return {};
  const load: MuscleLoad = {};
  for (const [muscle, value] of raw) load[muscle] = value / max;
  return load;
}

export type BodyHighlight = { slug: BodySlug; intensity: 1 | 2 | 3 };

function intensityOf(value: number): 0 | 1 | 2 | 3 {
  if (value >= 0.67) return 3;
  if (value >= 0.34) return 2;
  if (value > 0) return 1;
  return 0;
}

/**
 * Highlighter regions for a load: intensity 1 (> 0), 2 (≥ 0.34), 3 (≥ 0.67). Several
 * muscles on one region take the max. Ordered by slug; unloaded regions are omitted.
 */
export function toBodyHighlighter(load: MuscleLoad): BodyHighlight[] {
  const best = new Map<BodySlug, 1 | 2 | 3>();
  for (const [name, value] of Object.entries(load)) {
    if (!isDatasetMuscle(name) || value === undefined) continue;
    const intensity = intensityOf(value);
    if (intensity === 0) continue;
    for (const slug of MUSCLE_TO_BODY_SLUGS[name]) {
      best.set(slug, Math.max(best.get(slug) ?? 0, intensity) as 1 | 2 | 3);
    }
  }
  return BODY_SLUGS.filter((slug) => best.has(slug)).map((slug) => ({
    slug,
    intensity: best.get(slug)!,
  }));
}
