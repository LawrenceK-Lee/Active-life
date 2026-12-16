// Engine input for one planner day (docs/SPEC.md §6 Nutrition, §9a). Pure: the hooks in
// mealPlans.ts gather the sources and call buildDayContext.
import type { Phase } from '@/domain/cycle';
import { addDays, diffDays, toDayNumber } from '@/domain/dates';
import {
  dailyTargets,
  hemisphereFor,
  type ActivityLevel,
  type NutritionGoal,
  type PlanItemStatus,
  type RecipeLite,
  type RecommendInput,
  type RecommendWeekInput,
  type Sex,
  type Targets,
  type TrainingIntensity,
} from '@/domain/nutrition';
import { seasonFor } from '@/domain/season';
import type { WeekPlan } from '@/domain/training';

import type { Tables } from './database.types';
import type { RecipeSummary } from './recipes';

export type DayContextProfile = Pick<
  Tables<'profiles'>,
  | 'sex'
  | 'birth_year'
  | 'height_cm'
  | 'weight_kg'
  | 'activity_level'
  | 'goal'
  | 'country'
  | 'diet_flags'
>;

export type RecentItem = { date: string; recipeId: string | null; status: PlanItemStatus };

export type DayContextSource = {
  date: string;
  uid: string;
  profile: DayContextProfile | null;
  cycleEnabled: boolean;
  /** null when cycle tracking is off. */
  phaseFor: ((date: string) => Phase | null) | null;
  /** The training week containing `date` (null while loading or without a plan). */
  weekPlan: WeekPlan | null;
  /** Own recipes plus the partner's shared ones (RLS decides). */
  recipes: readonly RecipeSummary[];
  /** Items of the days before `date` (only the last 3 days count). */
  recentItems: readonly RecentItem[];
};

/** The per-day pieces recommendWeek fills in itself are left out. */
export type WeekSource = Omit<
  RecommendWeekInput,
  'startDate' | 'days' | 'locked' | 'recentRecipeIds' | 'seed'
>;

export type DayContext = {
  date: string;
  /** recommendDay input without `locked` (filled from the day's items). */
  input: RecommendInput;
  targets: Targets;
  /** Targets used defaults (missing body metrics or activity level). */
  estimated: boolean;
  recipes: RecipeLite[];
  recipesById: ReadonlyMap<string, RecipeLite>;
  week: WeekSource;
  uid: string;
};

const SEXES: readonly Sex[] = ['female', 'male'];
const ACTIVITY: readonly ActivityLevel[] = [
  'sedentary',
  'light',
  'moderate',
  'active',
  'very_active',
];
const GOALS: readonly NutritionGoal[] = ['lose', 'maintain', 'gain'];
const RECENT_DAYS = 3;

const pick = <T extends string>(list: readonly T[], v: string | null | undefined): T | null =>
  v != null && (list as readonly string[]).includes(v) ? (v as T) : null;
const numOrNull = (v: number | null | undefined) => (v == null ? null : Number(v));

/** FNV-1a 32-bit hash: a stable seed per user and day. */
export function seedFor(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function recipeToLite(r: RecipeSummary): RecipeLite {
  const n = r.nutrients;
  const perServing: RecipeLite['perServing'] = n ? { ...n } : { kcal: null };
  if (n) {
    delete (perServing as Record<string, unknown>).coverage;
    delete (perServing as Record<string, unknown>).sources;
  }
  return {
    id: r.id,
    ownerId: r.owner_id,
    title: r.title,
    mealTypes: [...r.meal_types],
    tags: [...r.tags],
    perServing,
  };
}

/** Recipe id → days since last used, from items 1–3 days before `date` (skipped ones ignored). */
export function recentRecipeIds(
  date: string,
  items: readonly RecentItem[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of items) {
    if (!item.recipeId || item.status === 'skipped') continue;
    const days = diffDays(date, item.date);
    if (days < 1 || days > RECENT_DAYS) continue;
    out[item.recipeId] = Math.min(out[item.recipeId] ?? Infinity, days);
  }
  return out;
}

/** Training intensity of `date` from the week plan; 'none' on rest days or outside the week. */
export function trainingIntensityFor(date: string, plan: WeekPlan | null): TrainingIntensity {
  return plan?.days.find((d) => d.date === date)?.intensity ?? 'none';
}

function localDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function buildDayContext(src: DayContextSource): DayContext {
  toDayNumber(src.date); // validates the date
  const p = src.profile;
  const phaseFor = src.cycleEnabled && src.phaseFor ? src.phaseFor : () => null;
  const phase = phaseFor(src.date);
  const trainingIntensity = trainingIntensityFor(src.date, src.weekPlan);
  const profile = {
    sex: pick(SEXES, p?.sex),
    birthYear: numOrNull(p?.birth_year),
    heightCm: numOrNull(p?.height_cm),
    weightKg: numOrNull(p?.weight_kg),
    activityLevel: pick(ACTIVITY, p?.activity_level),
    goal: pick(GOALS, p?.goal),
    cycleEnabled: src.cycleEnabled,
  };
  const targets = dailyTargets({ ...profile, today: src.date, trainingIntensity, phase });
  const hemisphere = hemisphereFor(p?.country);
  const recipes = src.recipes.map(recipeToLite);
  const dietFlags = [...(p?.diet_flags ?? [])];
  const { estimated, ...macroTargets } = targets;

  return {
    date: src.date,
    uid: src.uid,
    targets,
    estimated,
    recipes,
    recipesById: new Map(recipes.map((r) => [r.id, r])),
    input: {
      date: src.date,
      targets: macroTargets,
      recipes,
      dietFlags,
      phase,
      season: seasonFor(localDate(src.date), hemisphere),
      trainingIntensity,
      recentRecipeIds: recentRecipeIds(src.date, src.recentItems),
      seed: seedFor(`${src.uid}:${src.date}`),
    },
    week: {
      profile,
      hemisphere,
      recipes,
      dietFlags,
      phaseFor,
      trainingFor: (d) => trainingIntensityFor(d, src.weekPlan),
    },
  };
}

/** The 3 days before `date` (inclusive range), for the recent-items query. */
export function recentRange(date: string): { from: string; to: string } {
  return { from: addDays(date, -RECENT_DAYS), to: addDays(date, -1) };
}
