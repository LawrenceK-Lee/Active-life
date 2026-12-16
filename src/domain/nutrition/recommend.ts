// Day-plan recommender (see docs/SPEC.md §6 Nutrition). Pure and deterministic: the same input,
// including `seed`, always gives the same plan.
//
// Scoring (lower is better), per candidate recipe and slot:
//   score = macroFit + variety penalty − bonuses
//   macroFit = weighted mean of relative distances |actual − target| / max(target, floor) for
//              kcal (1.0), protein (1.2), carbs (0.5), fat (0.5), each capped at MAX_REL_DISTANCE,
//              at the best of servings 1 / 1.5 / 2 (1 / 2 for snacks). A recipe with unknown kcal
//              gets the flat NULL_KCAL_FIT instead. An unknown macro counts as distance 1.
// A slot whose best score is above HINT_THRESHOLD (or that has no candidate) gets a
// FindRecipeHint instead of a recipe.
import type { Phase } from '@/domain/cycle';
import type { Season } from '@/domain/season';
import { dietStyle, recipeFitsDiet, type DietStyle } from './diet';
import type { MacroSet, TrainingIntensity } from './targets';
import type { Nutrients } from './types';

export type Slot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

/** Canonical slot list (also the default `slots`). */
export const SLOTS: readonly Slot[] = ['breakfast', 'lunch', 'dinner', 'snack'];
/** Order of the slots within a day (used by re-planning: "later" slots). */
export const DAY_ORDER: readonly Slot[] = ['breakfast', 'lunch', 'snack', 'dinner'];
/** Greedy fill order: biggest slots first. */
export const GREEDY_ORDER: readonly Slot[] = ['dinner', 'lunch', 'breakfast', 'snack'];
export const SLOT_SHARES: Record<Slot, number> = {
  breakfast: 0.25,
  lunch: 0.3,
  dinner: 0.35,
  snack: 0.1,
};

export type RecipeLite = {
  id: string;
  ownerId: string;
  title: string;
  mealTypes: Slot[];
  tags: string[];
  perServing: Partial<Nutrients> & { kcal: number | null };
};

/** A slot the user has already eaten, chosen or skipped. */
export type LockedItem =
  | { kind: 'recipe'; recipe: RecipeLite; servings: number }
  | { kind: 'custom'; nutrients: Partial<Nutrients> | null; label: string }
  | { kind: 'skipped' };

export type SuggestedItem = {
  kind: 'suggested';
  recipe: RecipeLite;
  servings: number;
  score: number;
};

export type FindRecipeHint = {
  slot: Slot;
  kcal: number;
  protein_g: number;
  /** Protein sources that fit the diet flags (iron-rich ones first during a period). */
  suggestions: string[];
  message: string;
};

export type HintItem = { kind: 'hint'; hint: FindRecipeHint };

export type PlanItem = LockedItem | SuggestedItem | HintItem;

export type RecommendInput = {
  date: string;
  targets: MacroSet;
  /** Slots to plan; defaults to all four. Locked slots are always included. */
  slots?: Slot[];
  recipes: RecipeLite[];
  dietFlags: string[];
  /** `null` in no-cycle mode (cycle tracking off) — no phase logic at all. */
  phase: Phase | null;
  season: Season;
  trainingIntensity: TrainingIntensity;
  /** Recipe id → days since last used (only entries within the last 3 days matter). */
  recentRecipeIds?: Record<string, number>;
  locked?: Partial<Record<Slot, LockedItem>>;
  seed: number;
};

export type DayPlan = {
  date: string;
  /** One entry per planned slot (slots left out of `slots` and not locked are absent). */
  items: Partial<Record<Slot, PlanItem>>;
  /** Locked + suggested nutrients (unknown values count as 0; hints count as 0). */
  totals: MacroSet;
  targets: MacroSet;
  /** Day targets minus the locked items (floored at 0): the budget split across open slots. */
  remaining: MacroSet;
  /** The share of `remaining` each open (unlocked) slot was planned against. */
  slotTargets: Partial<Record<Slot, MacroSet>>;
  /** Short UI strings per slot, e.g. "Iron-rich for your period". */
  reasons: Record<Slot, string[]>;
};

// ---------------------------------------------------------------------------
// Tunables
// ---------------------------------------------------------------------------

export const MACRO_WEIGHTS = { kcal: 1.0, protein_g: 1.2, carbs_g: 0.5, fat_g: 0.5 } as const;
/** Denominator floors so a near-zero target does not explode the relative distance. */
const MACRO_FLOORS = { kcal: 50, protein_g: 5, carbs_g: 5, fat_g: 3 } as const;
const FIT_KEYS = ['kcal', 'protein_g', 'carbs_g', 'fat_g'] as const;
const WEIGHT_SUM = FIT_KEYS.reduce((s, k) => s + MACRO_WEIGHTS[k], 0);
export const MAX_REL_DISTANCE = 3;

/** Subtracted from the score when the condition holds. */
export const BONUS = {
  /** Menstrual: iron ≥ 3 mg per serving or tag `high-iron`. */
  menstrualIron: 0.15,
  /** Luteal: magnesium ≥ 60 mg per serving, or complex carbs (see `isComplexCarb`). */
  lutealMagnesiumOrComplexCarb: 0.1,
  /** Follicular / ovulatory on a training day: tag `high-protein`. */
  phaseHighProtein: 0.05,
  /** `warming` in autumn/winter, `fresh` in spring/summer. */
  season: 0.08,
  /** Moderate or hard training day: protein supplies ≥ 25% of the recipe's kcal. */
  trainingProtein: 0.1,
} as const;

export const VARIETY_PENALTY = {
  /** Used today or yesterday (days since ≤ 1). */
  strong: 0.6,
  /** Used 2 days ago. */
  mild: 0.2,
  /** Used 3 days ago (milder still, so older repeats lose ties to newer ones). */
  mildest: 0.1,
} as const;

/** Flat macro-fit for a recipe with unknown kcal: worse than any reasonable fit, still usable. */
export const NULL_KCAL_FIT = 0.7;
/** Best score above this → FindRecipeHint for the slot. */
export const HINT_THRESHOLD = 0.9;

export const IRON_RICH_MG = 3;
export const MAGNESIUM_RICH_MG = 60;
export const PROTEIN_DENSE_SHARE = 0.25;
/** Complex carbs: one of these tags, or fibre ≥ 5 g with known sugar ≤ 10 g per serving. */
export const COMPLEX_CARB_TAGS: readonly string[] = ['complex-carbs', 'wholegrain', 'high-fibre'];

const EPS = 1e-9;

// ---------------------------------------------------------------------------
// Macro helpers
// ---------------------------------------------------------------------------

const MACRO_KEYS = ['kcal', 'protein_g', 'carbs_g', 'fat_g', 'fibre_g', 'iron_mg'] as const;

export function zeroMacros(): MacroSet {
  return { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fibre_g: 0, iron_mg: 0 };
}

function combine(a: MacroSet, b: MacroSet, f: (x: number, y: number) => number): MacroSet {
  const out = zeroMacros();
  for (const k of MACRO_KEYS) out[k] = f(a[k], b[k]);
  return out;
}

export const addMacros = (a: MacroSet, b: MacroSet) => combine(a, b, (x, y) => x + y);
export const subMacros = (a: MacroSet, b: MacroSet) => combine(a, b, (x, y) => x - y);
export function scaleMacros(a: MacroSet, f: number): MacroSet {
  return combine(a, a, (x) => x * f);
}
export const floorMacros = (a: MacroSet) => combine(a, a, (x) => Math.max(0, x));

const num = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? 0 : v);

/** Nutrients × servings as a MacroSet; unknown values count as 0. */
export function nutrientsToMacros(n: Partial<Nutrients>, servings = 1): MacroSet {
  return {
    kcal: num(n.kcal) * servings,
    protein_g: num(n.protein_g) * servings,
    carbs_g: num(n.carbs_g) * servings,
    fat_g: num(n.fat_g) * servings,
    fibre_g: num(n.fibre_g) * servings,
    iron_mg: num(n.iron_mg) * servings,
  };
}

/** The slot's share of the day targets, used as an estimate for unknown nutrients. */
export function slotShareEstimate(slot: Slot, dayTargets: MacroSet): MacroSet {
  return scaleMacros(dayTargets, SLOT_SHARES[slot]);
}

/**
 * What a locked item counts against the day: skipped 0; custom its nutrients, or the slot's
 * share of the day as an estimate when nutrients (or their kcal) are unknown; a recipe its
 * per-serving nutrients × servings, with the same estimate when its kcal is unknown.
 */
export function lockedContribution(item: LockedItem, slot: Slot, dayTargets: MacroSet): MacroSet {
  switch (item.kind) {
    case 'skipped':
      return zeroMacros();
    case 'custom':
      return item.nutrients && item.nutrients.kcal != null
        ? nutrientsToMacros(item.nutrients)
        : slotShareEstimate(slot, dayTargets);
    case 'recipe':
      return item.recipe.perServing.kcal != null
        ? nutrientsToMacros(item.recipe.perServing, item.servings)
        : slotShareEstimate(slot, dayTargets);
  }
}

export function isLocked(item: PlanItem | undefined): item is LockedItem {
  return !!item && (item.kind === 'recipe' || item.kind === 'custom' || item.kind === 'skipped');
}

/** Sum of a plan's items: locked contributions + suggested recipes; hints count as 0. */
export function computeTotals(
  items: Partial<Record<Slot, PlanItem>>,
  dayTargets: MacroSet,
): MacroSet {
  let total = zeroMacros();
  for (const slot of SLOTS) {
    const item = items[slot];
    if (!item || item.kind === 'hint') continue;
    total = addMacros(
      total,
      item.kind === 'suggested'
        ? nutrientsToMacros(item.recipe.perServing, item.servings)
        : lockedContribution(item, slot, dayTargets),
    );
  }
  return total;
}

function relDistance(
  actual: number | null | undefined,
  target: number,
  key: (typeof FIT_KEYS)[number],
): number {
  if (actual == null || !Number.isFinite(actual)) return 1;
  return Math.min(
    MAX_REL_DISTANCE,
    Math.abs(actual - target) / Math.max(target, MACRO_FLOORS[key]),
  );
}

/** Weighted relative distance of `actual` from `target` over kcal/protein/carbs/fat (0 = exact). */
export function macroDistance(
  actual: Partial<Record<(typeof FIT_KEYS)[number], number | null>>,
  target: MacroSet,
): number {
  let sum = 0;
  for (const k of FIT_KEYS) sum += MACRO_WEIGHTS[k] * relDistance(actual[k], target[k], k);
  return sum / WEIGHT_SUM;
}

function recipeFitAt(recipe: RecipeLite, servings: number, target: MacroSet): number {
  const p = recipe.perServing;
  if (p.kcal == null || !Number.isFinite(p.kcal)) return NULL_KCAL_FIT;
  const scale = (v: number | null | undefined) => (v == null ? v : v * servings);
  return macroDistance(
    {
      kcal: p.kcal * servings,
      protein_g: scale(p.protein_g),
      carbs_g: scale(p.carbs_g),
      fat_g: scale(p.fat_g),
    },
    target,
  );
}

export function servingOptions(slot: Slot): readonly number[] {
  return slot === 'snack' ? [1, 2] : [1, 1.5, 2];
}

// ---------------------------------------------------------------------------
// Context, bonuses, ranking
// ---------------------------------------------------------------------------

export type ScoringContext = {
  phase: Phase | null;
  season: Season;
  trainingIntensity: TrainingIntensity;
  recent: Record<string, number>;
  dietFlags: string[];
  /** Diet-filtered recipe pool. */
  pool: RecipeLite[];
  /** Seeded tie-breaker per recipe id. */
  jitter: Map<string, number>;
};

/** mulberry32: tiny seeded PRNG returning floats in [0, 1). */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildContext(input: RecommendInput): ScoringContext {
  const pool = input.recipes.filter((r) => recipeFitsDiet(r.tags, input.dietFlags));
  const rng = createRng(input.seed);
  const jitter = new Map<string, number>();
  const ids = [...new Set(input.recipes.map((r) => r.id))].sort();
  for (const id of ids) jitter.set(id, rng());
  return {
    phase: input.phase,
    season: input.season,
    trainingIntensity: input.trainingIntensity,
    recent: input.recentRecipeIds ?? {},
    dietFlags: input.dietFlags,
    pool,
    jitter,
  };
}

/** Recipes with no meal types are allowed for lunch and dinner. */
export function recipeAllowedInSlot(recipe: RecipeLite, slot: Slot): boolean {
  if (recipe.mealTypes.length === 0) return slot === 'lunch' || slot === 'dinner';
  return recipe.mealTypes.includes(slot);
}

const hasTag = (recipe: RecipeLite, tag: string) =>
  recipe.tags.some((t) => t.trim().toLowerCase() === tag);

export function isIronRich(recipe: RecipeLite): boolean {
  return num(recipe.perServing.iron_mg) >= IRON_RICH_MG || hasTag(recipe, 'high-iron');
}

export function isMagnesiumRich(recipe: RecipeLite): boolean {
  return num(recipe.perServing.magnesium_mg) >= MAGNESIUM_RICH_MG;
}

export function isComplexCarb(recipe: RecipeLite): boolean {
  if (COMPLEX_CARB_TAGS.some((t) => hasTag(recipe, t))) return true;
  const { fibre_g, sugar_g } = recipe.perServing;
  return fibre_g != null && fibre_g >= 5 && sugar_g != null && sugar_g <= 10;
}

export function isProteinDense(recipe: RecipeLite): boolean {
  const { kcal, protein_g } = recipe.perServing;
  if (kcal == null || protein_g == null || kcal <= 0) return false;
  return (protein_g * 4) / kcal >= PROTEIN_DENSE_SHARE;
}

/** Bonuses and penalties that do not depend on servings, plus their UI reasons. */
function adjustments(
  recipe: RecipeLite,
  ctx: ScoringContext,
): { adjust: number; reasons: string[] } {
  let adjust = 0;
  const reasons: string[] = [];
  const training = ctx.trainingIntensity !== 'none';

  if (ctx.phase === 'menstrual' && isIronRich(recipe)) {
    adjust -= BONUS.menstrualIron;
    reasons.push('Iron-rich for your period');
  } else if (ctx.phase === 'luteal') {
    if (isMagnesiumRich(recipe)) {
      adjust -= BONUS.lutealMagnesiumOrComplexCarb;
      reasons.push('Magnesium-rich for your luteal phase');
    } else if (isComplexCarb(recipe)) {
      adjust -= BONUS.lutealMagnesiumOrComplexCarb;
      reasons.push('Complex carbs for your luteal phase');
    }
  } else if (
    (ctx.phase === 'follicular' || ctx.phase === 'ovulatory') &&
    training &&
    hasTag(recipe, 'high-protein')
  ) {
    adjust -= BONUS.phaseHighProtein;
    reasons.push(`High protein for your ${ctx.phase} phase`);
  }

  const cold = ctx.season === 'autumn' || ctx.season === 'winter';
  if (cold && hasTag(recipe, 'warming')) {
    adjust -= BONUS.season;
    reasons.push(`Warming for ${ctx.season}`);
  } else if (!cold && hasTag(recipe, 'fresh')) {
    adjust -= BONUS.season;
    reasons.push(`Fresh for ${ctx.season}`);
  }

  if (
    (ctx.trainingIntensity === 'moderate' || ctx.trainingIntensity === 'hard') &&
    isProteinDense(recipe)
  ) {
    adjust -= BONUS.trainingProtein;
    reasons.push('High protein for training day');
  }

  const since = ctx.recent[recipe.id];
  if (since != null && since <= 1) adjust += VARIETY_PENALTY.strong;
  else if (since != null && since <= 2) adjust += VARIETY_PENALTY.mild;
  else if (since != null && since <= 3) adjust += VARIETY_PENALTY.mildest;

  if (recipe.perServing.kcal == null) reasons.push('No nutrition info yet');
  return { adjust, reasons };
}

export type ScoredOption = {
  recipe: RecipeLite;
  servings: number;
  score: number;
  /** The macro-fit part of the score (before bonuses and penalties). */
  fit: number;
  /** Bonuses (negative) + penalties (positive). */
  adjust: number;
  reasons: string[];
};

const GOOD_FIT = 0.15;

function withFitReasons(
  base: string[],
  fit: number,
  servings: number,
  recipe: RecipeLite,
): string[] {
  const reasons = [...base];
  if (recipe.perServing.kcal != null && fit <= GOOD_FIT)
    reasons.push('Fits your remaining targets');
  if (servings !== 1) reasons.push(`${servings} servings`);
  return reasons;
}

/** Every serving option of a recipe for a slot target, scored. */
function scoreAllServings(
  recipe: RecipeLite,
  slot: Slot,
  target: MacroSet,
  ctx: ScoringContext,
): ScoredOption[] {
  const { adjust, reasons } = adjustments(recipe, ctx);
  return servingOptions(slot).map((servings) => {
    const fit = recipeFitAt(recipe, servings, target);
    return {
      recipe,
      servings,
      fit,
      adjust,
      score: fit + adjust,
      reasons: withFitReasons(reasons, fit, servings, recipe),
    };
  });
}

/** The recipe at its best serving size for the slot target. */
export function scoreRecipe(
  recipe: RecipeLite,
  slot: Slot,
  target: MacroSet,
  ctx: ScoringContext,
): ScoredOption {
  return scoreAllServings(recipe, slot, target, ctx).reduce((best, o) =>
    o.score < best.score - EPS ? o : best,
  );
}

export function compareOptions(ctx: ScoringContext) {
  return (a: ScoredOption, b: ScoredOption) => {
    if (Math.abs(a.score - b.score) > EPS) return a.score - b.score;
    return (ctx.jitter.get(a.recipe.id) ?? 0) - (ctx.jitter.get(b.recipe.id) ?? 0);
  };
}

/** Candidates for a slot (diet-filtered, meal type allowed, not excluded), best first. */
export function rankCandidates(
  slot: Slot,
  target: MacroSet,
  ctx: ScoringContext,
  exclude: ReadonlySet<string>,
): ScoredOption[] {
  return ctx.pool
    .filter((r) => !exclude.has(r.id) && recipeAllowedInSlot(r, slot))
    .map((r) => scoreRecipe(r, slot, target, ctx))
    .sort(compareOptions(ctx));
}

// ---------------------------------------------------------------------------
// Hints
// ---------------------------------------------------------------------------

const PROTEIN_SOURCES: Record<DietStyle, readonly string[]> = {
  omnivore: ['chicken', 'beef', 'salmon', 'eggs', 'Greek yoghurt'],
  pescatarian: ['salmon', 'tuna', 'prawns', 'eggs', 'Greek yoghurt'],
  vegetarian: ['eggs', 'Greek yoghurt', 'tofu', 'lentils', 'chickpeas'],
  vegan: ['tofu', 'tempeh', 'lentils', 'chickpeas', 'edamame'],
};
const IRON_RICH_SOURCES: readonly string[] = ['beef', 'lentils', 'spinach', 'tofu'];
const MEAT = new Set(['chicken', 'beef']);
const DAIRY = new Set(['Greek yoghurt']);

/** Protein sources that fit the diet flags; iron-rich ones first during a period. */
export function proteinSuggestions(dietFlags: readonly string[], phase: Phase | null): string[] {
  const style = dietStyle(dietFlags);
  const dairyFree = dietFlags.some((f) => f.trim().toLowerCase() === 'dairy_free');
  const allowed = (s: string) =>
    (style === 'omnivore' || !MEAT.has(s)) && !(dairyFree && DAIRY.has(s));
  const list =
    phase === 'menstrual'
      ? [...IRON_RICH_SOURCES, ...PROTEIN_SOURCES[style]]
      : [...PROTEIN_SOURCES[style]];
  return [...new Set(list.filter(allowed))];
}

export function makeHint(
  slot: Slot,
  target: MacroSet,
  dietFlags: readonly string[],
  phase: Phase | null,
): FindRecipeHint {
  const kcal = Math.round(target.kcal / 10) * 10;
  const protein_g = Math.round(target.protein_g);
  const suggestions = proteinSuggestions(dietFlags, phase);
  const examples = suggestions.slice(0, 3).join(', ');
  return {
    slot,
    kcal,
    protein_g,
    suggestions,
    message: `No recipe fits — try a ~${kcal} kcal ${slot} with ~${protein_g} g protein (e.g. ${examples}).`,
  };
}

// ---------------------------------------------------------------------------
// recommendDay
// ---------------------------------------------------------------------------

function emptyReasons(): Record<Slot, string[]> {
  return { breakfast: [], lunch: [], dinner: [], snack: [] };
}

type Pick = { slot: Slot; option: ScoredOption };

export function recommendDay(input: RecommendInput): DayPlan {
  const locked = input.locked ?? {};
  const wanted = new Set<Slot>([...(input.slots ?? SLOTS), ...(Object.keys(locked) as Slot[])]);
  const slots = DAY_ORDER.filter((s) => wanted.has(s));
  const ctx = buildContext(input);

  const items: Partial<Record<Slot, PlanItem>> = {};
  const reasons = emptyReasons();
  const used = new Set<string>();
  let lockedTotal = zeroMacros();
  for (const slot of slots) {
    const item = locked[slot];
    if (!item) continue;
    items[slot] = item;
    lockedTotal = addMacros(lockedTotal, lockedContribution(item, slot, input.targets));
    if (item.kind === 'recipe') used.add(item.recipe.id);
  }

  const remaining = floorMacros(subMacros(input.targets, lockedTotal));
  const open = slots.filter((s) => !locked[s]);
  const shareSum = open.reduce((s, slot) => s + SLOT_SHARES[slot], 0);
  const slotTargets: Partial<Record<Slot, MacroSet>> = {};
  for (const slot of open) slotTargets[slot] = scaleMacros(remaining, SLOT_SHARES[slot] / shareSum);

  // Greedy fill, biggest slots first.
  const picks: Pick[] = [];
  for (const slot of GREEDY_ORDER) {
    const target = slotTargets[slot];
    if (!target) continue;
    const best = rankCandidates(slot, target, ctx, used)[0];
    if (!best || best.score > HINT_THRESHOLD) {
      items[slot] = { kind: 'hint', hint: makeHint(slot, target, input.dietFlags, input.phase) };
      continue;
    }
    picks.push({ slot, option: best });
    used.add(best.recipe.id);
  }

  improvePicks(picks, lockedTotal, input.targets, slotTargets, ctx, used);

  for (const { slot, option } of picks) {
    items[slot] = {
      kind: 'suggested',
      recipe: option.recipe,
      servings: option.servings,
      score: option.score,
    };
    reasons[slot] = option.reasons;
  }

  return {
    date: input.date,
    items,
    totals: computeTotals(items, input.targets),
    targets: input.targets,
    remaining,
    slotTargets,
    reasons,
  };
}

/**
 * Day objective for the improvement pass: n × (day-level macro distance) + Σ bonuses/penalties.
 * Scaling the day distance by the number of suggested slots keeps it comparable with the sum of
 * per-slot fits the greedy step minimised, so the pass trades macro balance against bonuses
 * on the same footing.
 */
function dayObjective(picks: Pick[], lockedTotal: MacroSet, targets: MacroSet): number {
  let total = lockedTotal;
  let adjust = 0;
  for (const { option } of picks) {
    total = addMacros(total, nutrientsToMacros(option.recipe.perServing, option.servings));
    adjust += option.adjust;
  }
  return picks.length * macroDistance(total, targets) + adjust;
}

/** One pass of single-slot swaps (recipe and/or servings), keeping each strict improvement. */
function improvePicks(
  picks: Pick[],
  lockedTotal: MacroSet,
  targets: MacroSet,
  slotTargets: Partial<Record<Slot, MacroSet>>,
  ctx: ScoringContext,
  used: Set<string>,
): void {
  const cmp = compareOptions(ctx);
  for (let i = 0; i < picks.length; i++) {
    const { slot, option: current } = picks[i];
    const target = slotTargets[slot]!;
    let bestObjective = dayObjective(picks, lockedTotal, targets);
    let bestOption: ScoredOption | null = null;
    const pool = ctx.pool.filter(
      (r) => recipeAllowedInSlot(r, slot) && (r.id === current.recipe.id || !used.has(r.id)),
    );
    const options = pool
      .flatMap((r) => scoreAllServings(r, slot, target, ctx))
      .filter((o) => o.score <= HINT_THRESHOLD)
      .sort(cmp);
    for (const option of options) {
      if (option.recipe.id === current.recipe.id && option.servings === current.servings) continue;
      picks[i] = { slot, option };
      const objective = dayObjective(picks, lockedTotal, targets);
      if (objective < bestObjective - EPS) {
        bestObjective = objective;
        bestOption = option;
      }
    }
    picks[i] = { slot, option: bestOption ?? current };
    if (bestOption && bestOption.recipe.id !== current.recipe.id) {
      used.delete(current.recipe.id);
      used.add(bestOption.recipe.id);
    }
  }
}
