// Week of day plans: recommendDay for consecutive dates, carrying variety across days.
import type { Phase } from '@/domain/cycle';
import { addDays, toDayNumber } from '@/domain/dates';
import { seasonFor, type Hemisphere } from '@/domain/season';
import {
  recommendDay,
  type DayPlan,
  type LockedItem,
  type RecipeLite,
  type Slot,
} from './recommend';
import { dailyTargets, type TargetsInput, type TrainingIntensity } from './targets';

export type RecommendWeekInput = {
  /** First date (ISO `YYYY-MM-DD`). */
  startDate: string;
  /** Number of days; default 7. */
  days?: number;
  /** Body metrics etc.; `today`, `trainingIntensity` and `phase` are filled in per day. */
  profile: Omit<TargetsInput, 'today' | 'trainingIntensity' | 'phase'>;
  hemisphere: Hemisphere;
  recipes: RecipeLite[];
  dietFlags: string[];
  slots?: Slot[];
  /** Cycle phase per date. Ignored (treated as null) when `profile.cycleEnabled` is false. */
  phaseFor: (date: string) => Phase | null;
  trainingFor: (date: string) => TrainingIntensity;
  /** Recipe id → days since last used, counted from `startDate` (1 = the day before). */
  recentRecipeIds?: Record<string, number>;
  /** Already-locked slots per date. */
  locked?: Record<string, Partial<Record<Slot, LockedItem>>>;
  seed: number;
};

/** Variety only looks back this many days. */
const RECENT_WINDOW = 3;

/** A per-day seed derived from the week seed (deterministic, distinct per day). */
function daySeed(seed: number, index: number): number {
  return (Math.imul(seed ^ 0x9e3779b9, 31) + Math.imul(index + 1, 0x85ebca6b)) >>> 0;
}

function localDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function recommendWeek(input: RecommendWeekInput): DayPlan[] {
  toDayNumber(input.startDate); // validates the date (throws RangeError)
  const count = input.days ?? 7;
  let recent: Record<string, number> = { ...(input.recentRecipeIds ?? {}) };
  const plans: DayPlan[] = [];

  for (let i = 0; i < count; i++) {
    const date = addDays(input.startDate, i);
    const phase = input.profile.cycleEnabled ? input.phaseFor(date) : null;
    const trainingIntensity = input.trainingFor(date);
    const targets = dailyTargets({ ...input.profile, today: date, trainingIntensity, phase });
    const plan = recommendDay({
      date,
      targets,
      slots: input.slots,
      recipes: input.recipes,
      dietFlags: input.dietFlags,
      phase,
      season: seasonFor(localDate(date), input.hemisphere),
      trainingIntensity,
      recentRecipeIds: recent,
      locked: input.locked?.[date],
      seed: daySeed(input.seed, i),
    });
    plans.push(plan);

    // Age the history by a day and record today's recipes as used 1 day ago.
    const next: Record<string, number> = {};
    for (const [id, days] of Object.entries(recent)) {
      if (days + 1 <= RECENT_WINDOW) next[id] = days + 1;
    }
    for (const item of Object.values(plan.items)) {
      if (item && (item.kind === 'suggested' || item.kind === 'recipe')) next[item.recipe.id] = 1;
    }
    recent = next;
  }
  return plans;
}
