// Day lookup and exercise swaps. Pure TS.
import { CORE_CATALOG, catalogEntry, filterForLevel, tierAvailable } from './catalog';
import type { EquipmentTier, PlannedDay, TrainingLevel, WeekPlan } from './types';

/** The planned day for `date`, or null on a rest day or a date outside the plan. */
export function suggestForDate(plan: WeekPlan, date: string): PlannedDay | null {
  return plan.days.find((day) => day.date === date) ?? null;
}

/**
 * Other catalog exercises of the same movement pattern that `equipment` covers (same or less
 * equipment), filtered for `level` like the planner does (beginners skip lifts flagged
 * not beginner-friendly unless nothing else fits), in catalog preference order.
 * Unknown slugs give []. `slug` itself and anything in `exclude` are left out.
 */
export function alternativesFor(
  slug: string,
  equipment: EquipmentTier,
  level: TrainingLevel,
  exclude: readonly string[] = [],
): string[] {
  const entry = catalogEntry(slug);
  if (!entry) return [];
  const options = CORE_CATALOG[entry.pattern].filter(
    (candidate) =>
      candidate.slug !== slug &&
      !exclude.includes(candidate.slug) &&
      tierAvailable(candidate.tier, equipment),
  );
  return filterForLevel(options, level).map((candidate) => candidate.slug);
}
